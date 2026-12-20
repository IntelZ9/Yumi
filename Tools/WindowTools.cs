using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Drawing.Imaging;

// One explicit top-level window per request. No global input or screen capture.
class WindowTools {
 delegate bool Callback(IntPtr window,IntPtr data);
 [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback,IntPtr data);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out int pid);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,StringBuilder text,int count);
 [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hwnd,IntPtr dc,uint flags);
 [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd,out Rect r);
 [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 struct Rect {public int l,t,r,b;}
 class Request {public bool slow{get;set;} public string before{get;set;} public string id{get;set;} public int exclude{get;set;} public string action{get;set;} public string key{get;set;} public string text{get;set;} public bool image{get;set;}}
 static JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=8000000};
 static void Write(object obj){Console.Write(json.Serialize(obj));}
 static string Clean(string s){return (s??"").Trim().Substring(0,Math.Min(120,(s??"").Trim().Length));}
 static string Identity(IntPtr h,int exclude,out string title){
  title="";int pid;GetWindowThreadProcessId(h,out pid);
  if(pid==exclude||pid<=0||!IsWindowVisible(h)||IsIconic(h))return null;
  var t=new StringBuilder(300);GetWindowText(h,t,t.Capacity);title=Clean(t.ToString());if(title=="")return null;
  using(var p=Process.GetProcessById(pid)){
   if(System.Text.RegularExpressions.Regex.IsMatch(p.ProcessName,@"^(?:cmd|powershell|pwsh|WindowsTerminal|conhost|CredentialUIBroker|consent|LogonUI|KeePass.*|1Password|Bitwarden|Yumi|regedit)$",System.Text.RegularExpressions.RegexOptions.IgnoreCase))return null;
   return h.ToInt64()+":"+pid+":"+p.StartTime.ToUniversalTime().Ticks;
  }
 }
 static string Capture(IntPtr h){
  Rect r;if(!GetWindowRect(h,out r))return null;
  int w=r.r-r.l,b=r.b-r.t;if(w<=0||b<=0||w>8000||b>6000)return null;
  using(var src=new Bitmap(w,b)){
   using(var g=Graphics.FromImage(src)){
    var dc=g.GetHdc();try{if(!PrintWindow(h,dc,2))return null;}finally{g.ReleaseHdc(dc);}
   }
   double scale=Math.Min(1,Math.Min(1280.0/w,900.0/b));
   using(var bmp=new Bitmap(src,Math.Max(1,(int)(w*scale)),Math.Max(1,(int)(b*scale))))
   using(var ms=new MemoryStream()){bmp.Save(ms,ImageFormat.Jpeg);return Convert.ToBase64String(ms.ToArray());}
  }
 }
 [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageW")] static extern IntPtr ReadText(IntPtr h,int message,IntPtr length,StringBuilder data);
 [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageW")] static extern IntPtr Insert(IntPtr h,int message,IntPtr undo,string data);
 [DllImport("user32.dll",EntryPoint="SendMessageW")] static extern IntPtr SelectRange(IntPtr h,int message,IntPtr start,IntPtr end);
 static string Normalize(string s){return s.Replace("\r\n","\n").Replace('\r','\n');}
 static void Draft(Request q,IntPtr handle,AutomationElement root){
  int pid;GetWindowThreadProcessId(handle,out pid);
  using(var p=Process.GetProcessById(pid))if(!p.ProcessName.Equals("notepad",StringComparison.OrdinalIgnoreCase))throw new Exception();
  if(!System.Text.RegularExpressions.Regex.IsMatch(q.key,@"^Yumi-[a-f0-9]{12}$")||q.text.Length>6000||q.before.Length>6000)throw new Exception();
  var editors=root.FindAll(TreeScope.Descendants,new OrCondition(new PropertyCondition(AutomationElement.ClassNameProperty,"RichEditD2DPT"),new PropertyCondition(AutomationElement.ClassNameProperty,"Edit")));
  IntPtr editor=IntPtr.Zero;bool rich=false;
  foreach(AutomationElement el in editors){
   var c=el.Current;
   if(c.IsOffscreen||c.IsPassword||!c.IsEnabled||c.NativeWindowHandle==0)continue;
   if(editor!=IntPtr.Zero||c.ProcessId!=pid)throw new Exception();
   editor=new IntPtr(c.NativeWindowHandle);rich=c.ClassName!="Edit";
  }
  if(editor==IntPtr.Zero)throw new Exception();
  string before=q.before,after=q.text;
  int i=0;
  while(i<before.Length&&i<after.Length&&before[i]==after[i])i++;
  if(i>0&&char.IsHighSurrogate(before[i-1]))i--;
  int tail=0;
  while(tail<Math.Min(before.Length,after.Length)-i&&before[before.Length-tail-1]==after[after.Length-tail-1])tail++;
  if(tail>0&&char.IsLowSurrogate(after[after.Length-tail]))tail--;
  for(;;){
   string title;
   if(Identity(handle,q.exclude,out title)!=q.id||!title.Contains(q.key)||!IsWindowVisible(editor))throw new Exception();
   var buf=new StringBuilder(16000);
   ReadText(editor,13,new IntPtr(buf.Capacity),buf);
   if(Normalize(buf.ToString())!=before){Write(new {error="The draft changed. I stopped to keep your edits."});return;}
   if(before==after){Write(new {ok=true});return;}
   int end=Math.Min(after.Length-tail,i+Math.Max(5,after.Length/70));
   if(end>i&&char.IsHighSurrogate(after[end-1]))end++;
   string nl=rich?"\r":"\r\n";
   int startIndex=before.Substring(0,i).Replace("\n",nl).Length;
   int endIndex=before.Substring(0,before.Length-tail).Replace("\n",nl).Length;
   SelectRange(editor,0xB1,new IntPtr(startIndex),new IntPtr(endIndex));
   Insert(editor,0xC2,new IntPtr(1),after.Substring(i,end-i).Replace("\n",nl));
   before=after.Substring(0,end)+after.Substring(after.Length-tail);
   i=end;
   System.Threading.Thread.Sleep(q.slow?75:35);
  }
 }
 static void Main(){
  Console.InputEncoding=new UTF8Encoding(false);Console.OutputEncoding=new UTF8Encoding(false);
  try{SetProcessDPIAware();Run(json.Deserialize<Request>(Console.ReadLine()));}
  catch(Exception){Write(new {error="The window changed or Windows could not access it. Select it again."});}
 }
 static void Run(Request q){
  if(q.action=="browserImage"){
   var owned=new IntPtr(long.Parse(q.id));int owner;GetWindowThreadProcessId(owned,out owner);
   if(owner!=q.exclude||IsIconic(owned)||!IsWindowVisible(owned))throw new Exception();
   Write(new {image=Capture(owned)});return;
  }
  var list=new List<object>();IntPtr handle=IntPtr.Zero;string title="";
  EnumWindows(delegate(IntPtr h,IntPtr d){
   try{string name;string id=Identity(h,q.exclude,out name);
    if(id!=null){if(q.action=="list"){using(var owner=Process.GetProcessById(int.Parse(id.Split(':')[1])))list.Add(new{id,title=name,app=owner.ProcessName});}else if(id==q.id){handle=h;title=name;return false;}}
   }catch{}return true;
  },IntPtr.Zero);
  if(q.action=="list"){Write(list);return;}
  if(handle==IntPtr.Zero)throw new Exception();
  var root=AutomationElement.FromHandle(handle);
  if(q.action=="draft"){Draft(q,handle,root);return;}
  var nodes=root.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.IsOffscreenProperty,false));
  var controls=new List<object>();var texts=new List<string>();
  bool sensitive=false;
  for(int n=0;n<nodes.Count&&n<1500;n++){
   var e=nodes[n];
   try{
    var c=e.Current;
    if(c.IsPassword){sensitive=true;continue;}
    string name=Clean(c.Name),type=c.ControlType.ProgrammaticName.Replace("ControlType.","");
    if(type=="Text"&&name.Length>0&&texts.Count<55)texts.Add(name);
    if(!c.IsEnabled||controls.Count>=120)continue;
    var ops=new List<string>();object pattern;
    if(e.TryGetCurrentPattern(InvokePattern.Pattern,out pattern))ops.Add("invoke");
    if(e.TryGetCurrentPattern(SelectionItemPattern.Pattern,out pattern))ops.Add("select");
    if(e.TryGetCurrentPattern(TogglePattern.Pattern,out pattern))ops.Add("toggle");
    if(e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern,out pattern))ops.Add("expand");
    if(e.TryGetCurrentPattern(ScrollPattern.Pattern,out pattern)&&((ScrollPattern)pattern).Current.VerticallyScrollable){ops.Add("down");ops.Add("up");}
    if(type=="Edit"&&e.TryGetCurrentPattern(ValuePattern.Pattern,out pattern)&&!((ValuePattern)pattern).Current.IsReadOnly)ops.Add("fill");
    if(ops.Count==0)continue;
    string state="";
    if(ops.Contains("toggle"))state=((TogglePattern)e.GetCurrentPattern(TogglePattern.Pattern)).Current.ToggleState.ToString();
    else if(ops.Contains("select"))state=((SelectionItemPattern)e.GetCurrentPattern(SelectionItemPattern.Pattern)).Current.IsSelected?"selected":"unselected";
    else if(ops.Contains("expand"))state=((ExpandCollapsePattern)e.GetCurrentPattern(ExpandCollapsePattern.Pattern)).Current.ExpandCollapseState.ToString();
    string key=json.Serialize(new object[]{title,e.GetRuntimeId(),c.AutomationId,type,name,n,state});
    if(q.action!="read"&&q.key==key&&ops.Contains(q.action)){
     if(sensitive||c.IsPassword||Identity(handle,q.exclude,out title)!=q.id)throw new Exception();
     try{
      switch(q.action){
       case "invoke":((InvokePattern)e.GetCurrentPattern(InvokePattern.Pattern)).Invoke();break;
       case "select":((SelectionItemPattern)e.GetCurrentPattern(SelectionItemPattern.Pattern)).Select();break;
       case "toggle":((TogglePattern)e.GetCurrentPattern(TogglePattern.Pattern)).Toggle();break;
       case "expand":((ExpandCollapsePattern)e.GetCurrentPattern(ExpandCollapsePattern.Pattern)).Expand();break;
       case "down":case "up":((ScrollPattern)e.GetCurrentPattern(ScrollPattern.Pattern)).Scroll(ScrollAmount.NoAmount,q.action=="up"?ScrollAmount.LargeDecrement:ScrollAmount.LargeIncrement);break;
       case "fill":if(q.text==null||q.text.Length>500)throw new Exception();((ValuePattern)e.GetCurrentPattern(ValuePattern.Pattern)).SetValue(q.text);break;
      }
      Write(new {ok=true});
     }catch{Write(new {error="Windows did not confirm the action. Check the window."});}
     return;
    }
    controls.Add(new {key,name,type,ops,state});
   }catch(ElementNotAvailableException){}
  }
  if(q.action!="read")throw new Exception();
  if(sensitive||nodes.Count>1500){Write(new {error="This view has a password field or too many elements. Choose a simpler window."});return;}
  if(Identity(handle,q.exclude,out title)!=q.id)throw new Exception();
  Write(new {title,controls,texts,image=q.image?Capture(handle):null});
 }
}
