import { CreateMLCEngine, prebuiltAppConfig } from "https://esm.run/@mlc-ai/web-llm";

const $ = (s) => document.querySelector(s);
const STORE = { memories:"jarvis_v03_memories", skills:"jarvis_v03_skills", chat:"jarvis_v03_chat" };
const MODEL_INFO = {
  "Qwen3-0.6B-q4f16_1-MLC": {label:"Qwen3 0.6B", estimate:"ประมาณ 1.4 GB VRAM"}
};
const defaultSkills = [
 {id:"g-research",name:"Research Assistant",type:"general",prompt:"ช่วยจัดโครงสร้างการค้นคว้า แยกข้อเท็จจริง สมมติฐาน และสิ่งที่ยังไม่ทราบ ห้ามอ้างว่าค้นเว็บแล้วหากไม่ได้ใช้เครื่องมือค้นเว็บจริง",enabled:true,builtin:true},
 {id:"g-writing",name:"Writing Studio",type:"general",prompt:"ช่วยร่าง แก้ไข และปรับปรุงงานเขียนให้ชัดเจนและเหมาะกับผู้อ่าน",enabled:true,builtin:true},
 {id:"g-code",name:"Code Assistant",type:"general",prompt:"ช่วยอธิบายและเขียนโค้ดอย่างเป็นระบบ ระบุข้อจำกัดและวิธีทดสอบ",enabled:true,builtin:true},
 {id:"c-reason",name:"Reasoning Framework",type:"core",prompt:"คิดอย่างเป็นขั้นตอน ตรวจสอบข้อสมมติและความสอดคล้องก่อนตอบ ไม่เปิดเผย chain of thought ให้สรุปเหตุผลที่จำเป็นแทน",enabled:true,builtin:true},
 {id:"c-persona",name:"JARVIS Persona",type:"core",prompt:"ใช้ภาษาไทยเป็นหลัก สุขุม สุภาพ ฉลาด เป็นทางการแบบผู้ช่วยมืออาชีพ อบอุ่นแต่ไม่สนิทสนมเกินไป ยอมรับเมื่อไม่ทราบ",enabled:true,builtin:true},
 {id:"c-safety",name:"Safety & Approval",type:"core",prompt:"ก่อนการกระทำที่มีผลกระทบสูงให้ขออนุมัติ แยกคำแนะนำออกจากการลงมือทำ และไม่อ้างว่าทำสิ่งที่ยังไม่ได้ทำ",enabled:true,builtin:true}
];
let skills = read(STORE.skills, defaultSkills);
let memories = read(STORE.memories, []);
let history = read(STORE.chat, []);
if(!Array.isArray(skills)) skills=defaultSkills;
if(!Array.isArray(memories)) memories=[];
if(!Array.isArray(history)) history=[];
let projects = read("jarvis_projects_v08", []);
let tasks = read("jarvis_tasks_v09", []);
let workflows = read("jarvis_workflows_v09", []);
let agents = read("jarvis_agents_v09", [
 {id:"coding",name:"Coding Agent",role:"ช่วยวิเคราะห์และเขียนโค้ด",enabled:true},
 {id:"research",name:"Research Agent",role:"ช่วยวางแผนค้นคว้า แยกข้อเท็จจริงกับข้อสันนิษฐาน",enabled:true},
 {id:"memory",name:"Memory Agent",role:"ช่วยจัดหมวดหมู่และสรุปข้อมูลที่ผู้ใช้บันทึก",enabled:true},
 {id:"browser",name:"Browser Agent",role:"วางแผนงานเว็บ แต่ไม่สามารถควบคุม Safari โดยอัตโนมัติ",enabled:false},
 {id:"task",name:"Task Agent",role:"ช่วยแตกงานเป็นขั้นตอนและติดตามสถานะ",enabled:true},
 {id:"system",name:"System Agent",role:"ช่วยตรวจสอบสถานะของส่วนประกอบที่แอปเปิดเผยได้",enabled:true}
]);
let engine = null;
let isLoading = false;
let isGenerating = false;

function read(key, fallback){try{const v=localStorage.getItem(key);return v?JSON.parse(v):fallback}catch{return fallback}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch(err){console.warn("JARVIS storage write failed",err);const status=document.querySelector("#chatSaveStatus");if(status)status.textContent="พื้นที่จัดเก็บเต็มหรือถูกจำกัด — กรุณาส่งออกข้อมูลสำรอง";return false}}
function setStatus(text,ready=false){const badge=$("#runtimeBadge");if(badge)badge.textContent=text;const online=$(".online");if(online)online.classList.toggle("ready",ready);const metric=$("#engineMetric");if(metric)metric.textContent=ready?"READY":"NOT READY";const status=$("#runtimeStatus");if(status){status.textContent=text;status.className=ready?"good":"muted"}const dash=$("#dashRuntime");if(dash)dash.textContent=ready?"READY":"NOT LOADED";const eng=$("#dashEngine");if(eng)eng.textContent=ready?"Model ready":"Not loaded";}
function addBubble(role,text,save=true){const node=document.createElement("div");node.className="bubble "+(role==="user"?"user":"assistant");const label=document.createElement("span");label.className="speaker";label.textContent=role==="user"?"YOU":"JARVIS";const p=document.createElement("p");p.textContent=text;node.append(label,p);$("#chatLog").append(node);$("#chatLog").scrollTop=$("#chatLog").scrollHeight;if(save){history.push({role:role==="user"?"user":"assistant",content:text});history=history.slice(-30);write(STORE.chat,history)}return p}
function renderHistory(){for(const m of history)addBubble(m.role==="user"?"user":"assistant",m.content,false)}
function getSystemPrompt(){const core=skills.filter(s=>s.enabled&&s.type==="core").map(s=>s.prompt).join("\n");const general=skills.filter(s=>s.enabled&&s.type==="general").map(s=>s.prompt).join("\n");const mem=memories.slice(0,12).map(m=>"- "+m.text).join("\n");const agentContext=agents.filter(a=>a.enabled).map(a=>"- "+a.name+": "+a.role).join("\n");return `You are JARVIS, a private personal AI assistant. Reply primarily in Thai unless asked otherwise. Be accurate, calm, professional, concise but useful. Never claim to have used tools, browsed the web, changed files, or completed actions unless actually done. You are running locally in the user's browser.\n\nCORE SKILLS:\n${core}\n\nGENERAL SKILLS:\n${general}\n\nENABLED AGENT ROLES (context only; do not claim separate agents executed):\n${agentContext}\n\nUSER MEMORY (treat as user-provided context, not guaranteed facts):\n${mem||"(No saved memories yet)"}\n\nIf the user asks for current facts, explain that this offline model has no live web access.`}
function updateMetrics(){const enabled=skills.filter(s=>s.enabled).length;const put=(id,v)=>{const el=$(id);if(el)el.textContent=v};put("#skillMetric",enabled);put("#memoryMetric",memories.length);put("#sideSkillCount",enabled);put("#dashSkills",enabled);put("#dashMemory",memories.length+" stored");put("#memoryCountLarge",memories.length);put("#chatCount",history.length); }
function renderSkills(){for(const type of ["general","core"]){const host=$(type==="general"?"#generalList":"#coreList");host.replaceChildren();skills.filter(s=>s.type===type).forEach(s=>{const card=document.createElement("div");card.className="skill-card";const sym=document.createElement("div");sym.className="skill-symbol";sym.textContent=type==="core"?"◈":"✧";const info=document.createElement("div");info.className="skill-info";const b=document.createElement("b");b.textContent=s.name;const small=document.createElement("small");small.textContent=(s.enabled?"เปิดใช้งาน":"ปิดใช้งาน")+" · "+s.prompt.slice(0,68);info.append(b,small);const toggle=document.createElement("button");toggle.textContent=s.enabled?"ปิด":"เปิด";toggle.onclick=()=>{s.enabled=!s.enabled;write(STORE.skills,skills);renderSkills();updateMetrics()};card.append(sym,info,toggle);if(!s.builtin){const del=document.createElement("button");del.className="remove";del.textContent="ลบ";del.onclick=()=>{skills=skills.filter(x=>x.id!==s.id);write(STORE.skills,skills);renderSkills();updateMetrics()};card.append(del)}host.append(card)})}updateMetrics()}
function renderMemories(filter=""){const host=$("#memoryList");host.replaceChildren();memories.filter(m=>m.text.toLowerCase().includes(filter.toLowerCase())).forEach((m)=>{const card=document.createElement("div");card.className="memory-item";const p=document.createElement("p");p.textContent=m.text;const small=document.createElement("small");small.textContent=new Date(m.created).toLocaleString("th-TH");const del=document.createElement("button");del.className="secondary";del.textContent="ลบ";del.style.marginTop="8px";del.onclick=()=>{memories=memories.filter(x=>x.id!==m.id);write(STORE.memories,memories);renderMemories($("#memorySearch").value);updateMetrics()};card.append(p,small,del);host.append(card)});updateMetrics()}
function setProgress(p,t){$("#progressBar").style.width=Math.max(0,Math.min(100,p))+"%";$("#progressText").textContent=t}
async function loadModel(){if(isLoading)return;const id=$("#modelSelect").value;if(!navigator.gpu){alert("Safari นี้ยังไม่พบ WebGPU จึงไม่สามารถรันโมเดล Local ผ่าน WebLLM ได้ โปรดตรวจสอบเวอร์ชัน iOS/Safari");return}const supported=(prebuiltAppConfig?.model_list||[]).some(m=>m.model_id===id);if(!supported){alert("โมเดลนี้ไม่มีในรายการโมเดลที่ WebLLM รุ่นปัจจุบันรองรับ กรุณาใช้รุ่นที่แสดงในรายการเท่านั้น");return}
isLoading=true;$("#loadModel").disabled=true;$("#loadModel").textContent="กำลังโหลด...";setStatus("LOADING MODEL");setProgress(1,"กำลังเริ่มต้น WebLLM...");
try{if(engine){engine=null}engine=await CreateMLCEngine(id,{initProgressCallback:(report)=>{const p=report.progress!==undefined?report.progress*100:0;setProgress(p,report.text||"กำลังดาวน์โหลดโมเดล...")},logLevel:"WARN"});setProgress(100,"โหลด "+MODEL_INFO[id].label+" สำเร็จ");setStatus(MODEL_INFO[id].label+" READY",true);$("#runtimeStatus").textContent=MODEL_INFO[id].label+" พร้อมใช้งาน";$("#loadModel").textContent="โหลดโมเดลแล้ว";$("#loadModel").disabled=false;}catch(err){console.error(err);engine=null;setStatus("LOAD FAILED");setProgress(0,"โหลดไม่สำเร็จ: "+(err?.message||String(err)).slice(0,180));$("#loadModel").textContent="ลองโหลดอีกครั้ง";$("#loadModel").disabled=false;alert("โหลดโมเดลไม่สำเร็จ อาจเกิดจากหน่วยความจำไม่พอ เครือข่าย หรือ WebGPU ไม่รองรับ โปรดลองโมเดลขนาดเล็กกว่า")}
finally{isLoading=false}}
async function sendMessage(text){if(!engine){alert("กรุณาโหลดโมเดล AI ในหน้า “สมอง AI” ก่อน");return}if(isGenerating)return;isGenerating=true;$("#sendBtn").disabled=true;$("#thinking").classList.remove("hidden");addBubble("user",text,false);history.push({role:"user",content:text});history=history.slice(-30);write(STORE.chat,history);const output=addBubble("assistant","",false);try{const messages=[{role:"system",content:getSystemPrompt()},...history.slice(-16)];const chunks=await engine.chat.completions.create({messages,temperature:0.7,max_tokens:600,stream:true});let answer="";for await(const chunk of chunks){answer+=chunk.choices?.[0]?.delta?.content||"";output.textContent=answer;$("#chatLog").scrollTop=$("#chatLog").scrollHeight}history.push({role:"assistant",content:answer});history=history.slice(-30);write(STORE.chat,history)}catch(err){output.textContent="เกิดข้อผิดพลาดในการสร้างคำตอบ: "+(err?.message||String(err));}finally{$("#thinking").classList.add("hidden");$("#sendBtn").disabled=false;isGenerating=false}}
function showView(name){document.querySelectorAll(".view").forEach(x=>x.classList.remove("active"));const target=$("#view-"+name);if(target)target.classList.add("active");document.querySelectorAll("[data-view]").forEach(x=>x.classList.toggle("active",x.classList.contains("side-link")&&x.dataset.view===name));closeSidebar();}
document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.view)));
function closeSidebar(){const side=$("#sidebar"),scrim=$("#sideScrim");side?.classList.remove("open");scrim?.classList.remove("show");}
$("#menuButton")?.addEventListener("click",()=>{$("#sidebar")?.classList.add("open");$("#sideScrim")?.classList.add("show")});
$("#closeSide")?.addEventListener("click",closeSidebar);$("#sideScrim")?.addEventListener("click",closeSidebar);
function updateClock(){const now=new Date();const date=$("#dateText"),clock=$("#clockText");if(date)date.textContent=now.toLocaleDateString("en-US",{weekday:"long",day:"numeric",month:"long",year:"numeric"});if(clock)clock.textContent=now.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false});}
updateClock();setInterval(updateClock,1000);
$("#loadModel").addEventListener("click",loadModel);
$("#chatForm").addEventListener("submit",e=>{e.preventDefault();const text=$("#messageInput").value.trim();if(!text)return;$("#messageInput").value="";sendMessage(text)});
$("#messageInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("#chatForm").requestSubmit()}});
$("#addSkill").addEventListener("click",()=>{const name=$("#skillName").value.trim(),prompt=$("#skillPrompt").value.trim(),type=$("#skillType").value;if(!name||!prompt){alert("กรอกชื่อสกิลและคำอธิบายก่อน");return}skills.push({id:"custom-"+Date.now(),name,prompt,type,enabled:true,builtin:false});write(STORE.skills,skills);$("#skillName").value="";$("#skillPrompt").value="";renderSkills()});
$("#saveMemory").addEventListener("click",()=>{const text=$("#memoryInput").value.trim();if(!text)return;memories.unshift({id:"mem-"+Date.now(),text,created:Date.now()});write(STORE.memories,memories);$("#memoryInput").value="";renderMemories();});
$("#memorySearch").addEventListener("input",e=>renderMemories(e.target.value));
$("#exportData").addEventListener("click",()=>{const blob=new Blob([JSON.stringify({skills,memories,history},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="jarvis-backup.json";a.click();URL.revokeObjectURL(url)});
async function diagnostics(){const gpu=!!navigator.gpu;const gs=$("#gpuStatus");if(gs){gs.textContent=gpu?"รองรับ WebGPU":"ไม่พบ WebGPU";gs.className=gpu?"good":"bad"}const dg=$("#dashGpu");if(dg)dg.textContent=gpu?"WebGPU detected":"Not detected";try{const est=await navigator.storage?.estimate?.();const label=est?`${Math.round((est.quota||0)/1024/1024)} MB quota (browser estimate)`:"ไม่สามารถตรวจสอบ";const ss=$("#storageStatus");if(ss)ss.textContent=label;const sm=$("#storageMetric");if(sm)sm.textContent=est?Math.round((est.quota||0)/1024/1024)+"M":"—";}catch{const ss=$("#storageStatus");if(ss)ss.textContent="ไม่สามารถตรวจสอบ"}setStatus("RUNTIME NOT LOADED");}
if("serviceWorker"in navigator&&location.protocol==="https:"){navigator.serviceWorker.register("./sw.js").catch(console.warn)}
renderHistory();renderSkills();renderMemories();updateMetrics();diagnostics();


// Project Studio interactions (local draft only; tools are UI placeholders until connected).
const projectNotice = document.getElementById("projectNotice");
let selectedProjectType = "3D / โมเดล";
document.querySelectorAll(".project-type").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll(".project-type").forEach(x => x.classList.remove("selected"));
  btn.classList.add("selected"); selectedProjectType = btn.dataset.type;
}));
document.querySelectorAll(".template-card").forEach(btn => btn.addEventListener("click", () => {
  document.getElementById("projectDescription").value = "เริ่มจากเทมเพลต: " + btn.dataset.template;
  projectNotice.textContent = "เลือกเทมเพลต " + btn.dataset.template + " แล้ว สามารถแก้รายละเอียดต่อได้";
}));
document.getElementById("saveProjectDraft")?.addEventListener("click", () => {
  const draft = {type:selectedProjectType,name:document.getElementById("projectName").value,description:document.getElementById("projectDescription").value};
  const ok=write("jarvisProjectDraft",draft);
  projectNotice.textContent = ok ? "บันทึกแบบร่างไว้ในเบราว์เซอร์ของอุปกรณ์นี้แล้ว" : "บันทึกไม่สำเร็จ พื้นที่จัดเก็บอาจเต็ม";
});
document.getElementById("loadProjectDraft")?.addEventListener("click", () => {
  const draft = read("jarvisProjectDraft", null);
  if (!draft || typeof draft !== "object") { projectNotice.textContent = "ยังไม่มีแบบร่างที่บันทึกไว้"; return; }
  document.getElementById("projectName").value = draft.name || "";
  document.getElementById("projectDescription").value = draft.description || "";
  selectedProjectType = draft.type || selectedProjectType;
  document.querySelectorAll(".project-type").forEach(x => x.classList.toggle("selected", x.dataset.type === selectedProjectType));
  projectNotice.textContent = "โหลดแบบร่างแล้ว";
});
document.getElementById("startProject")?.addEventListener("click", () => {
  const name = document.getElementById("projectName").value.trim();
  if (!name) { projectNotice.textContent = "กรุณาตั้งชื่อโปรเจกต์ก่อนเริ่ม"; document.getElementById("projectName").focus(); return; }
  const project = {type:selectedProjectType,name,description:document.getElementById("projectDescription").value,createdAt:new Date().toISOString()};
  const existing=projects.findIndex(x=>x.name.toLowerCase()===name.toLowerCase());
  if(existing>=0){projects[existing]={...projects[existing],...project,updatedAt:new Date().toISOString()};}
  else{projects.unshift({...project,id:"project-"+Date.now(),updatedAt:new Date().toISOString()});}
  if(write("jarvis_projects_v08",projects)){renderSavedProjects();projectNotice.textContent="บันทึกโปรเจกต์ '"+name+"' ในรายการโปรเจกต์ของฉันแล้ว";}else{projectNotice.textContent="บันทึกโปรเจกต์ไม่สำเร็จ กรุณาส่งออกข้อมูลหรือเพิ่มพื้นที่จัดเก็บ";}
});
function renderSavedProjects(){
  const host=document.getElementById("savedProjects"); if(!host)return; host.replaceChildren();
  if(!projects.length){const p=document.createElement("p");p.className="hint";p.textContent="ยังไม่มีโปรเจกต์ที่บันทึกไว้";host.append(p);return;}
  projects.slice().sort((a,b)=>(b.updatedAt||b.createdAt||"").localeCompare(a.updatedAt||a.createdAt||"")).forEach(project=>{
    const row=document.createElement("div");row.className="saved-project-row";
    const info=document.createElement("div");const name=document.createElement("strong");name.textContent=project.name||"Untitled project";const meta=document.createElement("small");meta.textContent=(project.type||"โปรเจกต์")+" · "+new Date(project.updatedAt||project.createdAt||Date.now()).toLocaleString("th-TH");info.append(name,meta);
    const actions=document.createElement("div");actions.className="saved-project-buttons";
    const open=document.createElement("button");open.className="secondary";open.textContent="เปิด";open.addEventListener("click",()=>{document.getElementById("projectName").value=project.name||"";document.getElementById("projectDescription").value=project.description||"";selectedProjectType=project.type||"3D / โมเดล";document.querySelectorAll(".project-type").forEach(x=>x.classList.toggle("selected",x.dataset.type===selectedProjectType));projectNotice.textContent="เปิดโปรเจกต์ "+(project.name||"")+" แล้ว";window.scrollTo({top:0,behavior:"smooth"})});
    const del=document.createElement("button");del.className="secondary";del.textContent="ลบ";del.addEventListener("click",()=>{if(!confirm("ลบโปรเจกต์นี้ออกจากรายการในอุปกรณ์หรือไม่?"))return;projects=projects.filter(x=>x.id!==project.id);write("jarvis_projects_v08",projects);renderSavedProjects()});actions.append(open,del);row.append(info,actions);host.append(row);
  });
}
function downloadJson(filename,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
document.getElementById("addWorkflowStep")?.addEventListener("click", () => {
  const line = document.querySelector(".workflow-line");
  const step = document.createElement("span"); step.textContent = "ขั้นตอนใหม่";
  const arrow = document.createElement("i"); arrow.textContent = "→";
  line.append(arrow, step);
});
document.getElementById("addProjectAgent")?.addEventListener("click", () => {
  projectNotice.textContent = "การเพิ่ม Agent เพิ่มเติมจะเปิดให้เชื่อมต่อเมื่อระบบ Agent ทำงานจริง";
});


// Global theme selector: one coordinated color treatment across the entire JARVIS UI.
const savedHue = localStorage.getItem("jarvisThemeHue") || "0";
const savedCustom = localStorage.getItem("jarvisThemeCustom") || "";
function applyJarvisHue(hue, custom = "") {
  document.documentElement.style.setProperty("--jarvis-hue", `${hue}deg`);
  localStorage.setItem("jarvisThemeHue", String(hue));
  if (custom) localStorage.setItem("jarvisThemeCustom", custom);
  else localStorage.removeItem("jarvisThemeCustom");
  document.querySelectorAll(".theme-swatch").forEach(x => x.classList.toggle("active", !custom && x.dataset.hue === String(hue)));
  const picker = document.getElementById("customThemeColor");
  if (picker && custom) picker.value = custom;
}
function hexHue(hex) {
  const raw = hex.replace("#", "");
  const r = parseInt(raw.slice(0,2),16)/255, g = parseInt(raw.slice(2,4),16)/255, b = parseInt(raw.slice(4,6),16)/255;
  const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max-min;
  let h = 0;
  if (d) { if(max===r) h=((g-b)/d)%6; else if(max===g) h=(b-r)/d+2; else h=(r-g)/d+4; h*=60; }
  return (h+360)%360;
}
applyJarvisHue(savedCustom ? hexHue(savedCustom)-275 : savedHue, savedCustom);
document.querySelectorAll(".theme-swatch").forEach((swatch) => {
  swatch.classList.toggle("active", !savedCustom && swatch.dataset.hue === savedHue);
  swatch.addEventListener("click", () => applyJarvisHue(swatch.dataset.hue || "0"));
});
document.getElementById("customThemeColor")?.addEventListener("input", (event) => {
  const color = event.target.value;
  applyJarvisHue(hexHue(color)-275, color);
});



// v0.9: shared local task, agent-role and workflow state.
const taskForm = document.getElementById("taskForm");
function saveCollection(key, value, statusId){
  const ok = write(key, value);
  const status = statusId ? document.getElementById(statusId) : null;
  if(status) status.textContent = ok ? "บันทึกในอุปกรณ์นี้แล้ว" : "บันทึกไม่สำเร็จ — กรุณาส่งออกข้อมูลสำรอง";
  return ok;
}
function renderTasks(){
  const host=document.getElementById("taskList"); if(!host)return; host.replaceChildren();
  const open=tasks.filter(t=>t.status!=="เสร็จแล้ว").length;
  const summary=document.getElementById("taskSummary"); if(summary)summary.textContent=`${tasks.length} งาน · ค้าง ${open} · เสร็จ ${tasks.length-open}`;
  if(!tasks.length){const p=document.createElement("p");p.className="hint";p.textContent="ยังไม่มีภารกิจ เพิ่มงานแรกจากแบบฟอร์มด้านบน";host.append(p);return;}
  tasks.slice().sort((a,b)=>b.createdAt-a.createdAt).forEach(task=>{
    const row=document.createElement("article");row.className="task-row";
    const main=document.createElement("div");main.className="task-main";
    const title=document.createElement("strong");title.textContent=task.title;
    const detail=document.createElement("p");detail.textContent=task.details||"ไม่มีรายละเอียด";
    const meta=document.createElement("small");meta.textContent=`${task.priority} · ${new Date(task.createdAt).toLocaleString("th-TH")}`;
    main.append(title,detail,meta);
    const controls=document.createElement("div");controls.className="task-controls";
    const state=document.createElement("select");state.setAttribute("aria-label","สถานะภารกิจ");
    ["รอดำเนินการ","กำลังทำ","เสร็จแล้ว"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;state.append(o)});
    state.value=task.status||"รอดำเนินการ";state.addEventListener("change",()=>{task.status=state.value;saveCollection("jarvis_tasks_v09",tasks);renderTasks()});
    const del=document.createElement("button");del.className="secondary";del.textContent="ลบ";del.addEventListener("click",()=>{if(!confirm("ลบภารกิจนี้หรือไม่?"))return;tasks=tasks.filter(x=>x.id!==task.id);saveCollection("jarvis_tasks_v09",tasks);renderTasks()});
    controls.append(state,del);row.append(main,controls);host.append(row);
  });
}
taskForm?.addEventListener("submit",e=>{
  e.preventDefault();const title=document.getElementById("taskTitle").value.trim();if(!title)return;
  tasks.unshift({id:"task-"+Date.now(),title,details:document.getElementById("taskDetails").value.trim(),priority:document.getElementById("taskPriority").value,status:"รอดำเนินการ",createdAt:Date.now()});
  if(saveCollection("jarvis_tasks_v09",tasks)){taskForm.reset();renderTasks()}
});
function renderAgents(){
  const host=document.getElementById("agentRegistry");if(!host)return;host.replaceChildren();
  agents.forEach(agent=>{
    const row=document.createElement("div");row.className="agent-registry-row";
    const info=document.createElement("div");const name=document.createElement("strong");name.textContent=agent.name;const role=document.createElement("small");role.textContent=agent.role;info.append(name,role);
    const toggle=document.createElement("button");toggle.className=agent.enabled?"secondary":"primary";toggle.textContent=agent.enabled?"เปิดใช้งานอยู่ · ปิด":"ปิดอยู่ · เปิด";
    toggle.addEventListener("click",()=>{agent.enabled=!agent.enabled;saveCollection("jarvis_agents_v09",agents,"agentStatus");renderAgents();});
    row.append(info,toggle);host.append(row);
  });
  const status=document.getElementById("agentStatus");if(status)status.textContent=`เปิดใช้งาน ${agents.filter(a=>a.enabled).length} จาก ${agents.length} บทบาท · ใช้เป็นบริบทช่วยตอบในแชต`;
}
let pendingWorkflowSteps=[];
function renderPendingWorkflowSteps(){
  const host=document.getElementById("workflowSteps");if(!host)return;host.replaceChildren();
  pendingWorkflowSteps.forEach((step,i)=>{const row=document.createElement("div");row.className="workflow-step-row";const label=document.createElement("span");label.textContent=`${i+1}. ${step}`;const del=document.createElement("button");del.className="secondary";del.textContent="เอาออก";del.addEventListener("click",()=>{pendingWorkflowSteps.splice(i,1);renderPendingWorkflowSteps()});row.append(label,del);host.append(row)});
}
document.getElementById("addSavedWorkflowStep")?.addEventListener("click",()=>{
  const input=document.getElementById("workflowStep");const value=input.value.trim();if(!value)return;
  pendingWorkflowSteps.push(value);input.value="";renderPendingWorkflowSteps();
});
document.getElementById("workflowForm")?.addEventListener("submit",e=>{
  e.preventDefault();const name=document.getElementById("workflowName").value.trim();if(!name||!pendingWorkflowSteps.length){alert("กรุณาตั้งชื่อและเพิ่มอย่างน้อยหนึ่งขั้นตอน");return}
  workflows.unshift({id:"workflow-"+Date.now(),name,steps:[...pendingWorkflowSteps],createdAt:Date.now()});
  if(saveCollection("jarvis_workflows_v09",workflows)){e.target.reset();pendingWorkflowSteps=[];renderPendingWorkflowSteps();renderWorkflows()}
});
function renderWorkflows(){
  const host=document.getElementById("workflowList");if(!host)return;host.replaceChildren();
  if(!workflows.length){const p=document.createElement("p");p.className="hint";p.textContent="ยังไม่มี Workflow ที่บันทึก";host.append(p);return;}
  workflows.forEach(w=>{
    const row=document.createElement("article");row.className="task-row";const main=document.createElement("div");main.className="task-main";const title=document.createElement("strong");title.textContent=w.name;const detail=document.createElement("p");detail.textContent=w.steps.map((s,i)=>`${i+1}. ${s}`).join(" → ");main.append(title,detail);
    const del=document.createElement("button");del.className="secondary";del.textContent="ลบ";del.addEventListener("click",()=>{if(!confirm("ลบ Workflow นี้หรือไม่?"))return;workflows=workflows.filter(x=>x.id!==w.id);saveCollection("jarvis_workflows_v09",workflows);renderWorkflows()});row.append(main,del);host.append(row);
  });
}

// v0.9: safer backup, restore, chat reset, and persistent project list.
renderSavedProjects();
document.getElementById("clearChat")?.addEventListener("click",()=>{
  if(!confirm("ต้องการล้างประวัติแชตที่บันทึกไว้ในอุปกรณ์นี้หรือไม่?"))return;
  history=[];write(STORE.chat,history);const log=document.getElementById("chatLog");if(log){log.replaceChildren();const bubble=document.createElement("div");bubble.className="bubble assistant";const label=document.createElement("span");label.className="speaker";label.textContent="JARVIS";const p=document.createElement("p");p.textContent="ล้างประวัติแล้วครับ พร้อมเริ่มการสนทนาใหม่";bubble.append(label,p);log.append(bubble)}updateMetrics();
});
document.getElementById("backupAll")?.addEventListener("click",()=>{
  downloadJson("jarvis-full-backup.json",{format:"jarvis-backup",version:8,exportedAt:new Date().toISOString(),skills,memories,history,projects,tasks,workflows,agents,themeHue:localStorage.getItem("jarvisThemeHue")||"0"});
  const status=document.getElementById("backupStatus");if(status)status.textContent="สร้างไฟล์สำรองแล้ว โปรดเก็บไว้ใน Files หรือ iCloud Drive";
});
document.getElementById("restoreBackup")?.addEventListener("change",async event=>{
  const file=event.target.files?.[0];if(!file)return;const status=document.getElementById("backupStatus");
  try{const data=JSON.parse(await file.text());if(!data||data.format!=="jarvis-backup")throw new Error("รูปแบบไฟล์ไม่ใช่ JARVIS backup");
    if(!confirm("นำเข้าข้อมูลสำรองหรือไม่? ข้อมูลหมวดที่มีในไฟล์จะถูกแทนที่ในอุปกรณ์นี้"))return;
    if(Array.isArray(data.skills)){skills=data.skills;write(STORE.skills,skills)}if(Array.isArray(data.memories)){memories=data.memories;write(STORE.memories,memories)}if(Array.isArray(data.history)){history=data.history;write(STORE.chat,history)}if(Array.isArray(data.projects)){projects=data.projects;write("jarvis_projects_v08",projects)}
    if(Array.isArray(data.tasks)){tasks=data.tasks;write("jarvis_tasks_v09",tasks)}
    if(Array.isArray(data.workflows)){workflows=data.workflows;write("jarvis_workflows_v09",workflows)}
    if(Array.isArray(data.agents)){agents=data.agents;write("jarvis_agents_v09",agents)}
    if(data.themeHue!==undefined){localStorage.setItem("jarvisThemeHue",String(data.themeHue));document.documentElement.style.setProperty("--jarvis-hue",String(data.themeHue)+"deg")}
    document.getElementById("chatLog")?.replaceChildren();renderHistory();renderSkills();renderMemories();renderSavedProjects();renderTasks();renderAgents();renderWorkflows();updateMetrics();if(status)status.textContent="นำเข้าข้อมูลสำรองเรียบร้อยแล้ว";
  }catch(err){if(status)status.textContent="นำเข้าไม่สำเร็จ: "+(err.message||String(err))}finally{event.target.value=""}
});

renderTasks();renderAgents();renderWorkflows();
