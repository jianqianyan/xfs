<script setup lang="ts">
import {reactive,computed,onMounted,nextTick} from 'vue'
import {useConsole} from './store'
const names=reactive<Record<number,string>>({})
const s=useConsole()
const modes=[['direct','广电运通直检'],['xfs','XFS 联调'],['mock','模拟操作']]
function selected(d:{id:number,aliases:string,found:string[]}){
  return names[d.id]||d.found[0]||d.aliases.split(' ')[0]
}
function called(report:any,key:string){
  return report.automatic?.some((c:{key:string})=>c.key===key)||report.test?.name===report.name&&report.test.calls?.some((c:{key:string})=>c.key===key)
}
const direct=computed(()=>s.data?.mode==='direct')
const mock=computed(()=>s.data?.mode==='mock')
async function checkXfs(){
  if(s.busy||s.data?.mode!=='xfs')return
  for(const d of s.data.devices){
    await s.status(d.id,selected(d))
    await s.status(d.id,selected(d),'caps')
  }
}
function save(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({time:new Date(),mode:s.data?.mode,logs:s.logs,scope:'设备测试，模拟结果仅供演示',devices:s.data?.devices.map(d=>({name:d.name,result:d.report??{found:d.found,fault:d.fault}}))},null,2)],{type:'application/json'}))
  a.download='GRG-I64P-report.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
onMounted(async()=>{
  if(!s.data)await s.refresh()
  await nextTick()
  if(s.data?.devices.length===5)window.terminal.ready()
})
</script>
<template>

<main>
<div class="modes" aria-label="测试环境">
  <button v-for="[key,label] in modes" :key="key" :aria-pressed="s.data?.mode===key"
    :disabled="s.busy" @click="s.data?.mode!==key && s.switchMode(key)">{{label}}</button>
</div>
<button class="refresh" :disabled="s.busy" @click="s.refresh">↻　{{direct?'重新检测':'刷新配置'}}</button>
<h1>{{direct?'广电运通 I64P 驱动检测':'终端设备'}}</h1>
<p v-if="direct">仅验证本机驱动，不代表设备在线。✓ 表示已加载并定位接口。方法测试仅用于空闲测试机，调用约定未经厂商确认。返回码需结合厂商文档判读。</p>
<p>{{mock?'所有操作使用测试数据，不会访问真实硬件。':s.data?.diagnostic}}</p>
<p v-if="s.data?.unavailable.length">未找到或无法读取 {{s.data.unavailable.join('、')}} 的 XFS 配置</p>
<div class="tools" v-if="s.data&&!mock">
  <button v-if="direct" class="primary" :disabled="s.busy" @click="s.batch">依次测试五项底层状态</button>
  <button v-if="!direct" class="primary" :disabled="s.busy" @click="checkXfs">逐项查询状态与能力</button>
  <button class="refresh" :disabled="s.busy" @click="s.printTest">系统打印 A4 测试页…</button>
  <p v-if="!direct">请仅使用测试证件、测试 IC 卡或测试码。读卡和扫码需要 XFS Manager，报告仅含字段名或长度。</p>
  <p v-else>批量检测仅打开实例、查询版本或状态并释放。打印走 Windows 对话框，需手动确认。</p>
</div>
<p role="status">{{s.pending||s.logs[0]}}</p>
<section>
<article v-for="d in s.data?.devices" :key="d.id">
<strong>{{d.name}}</strong>
<div v-if="direct" style="grid-column:2/-1">
<template v-if="d.report">
<button class="primary" style="float:right" :disabled="s.busy" @click="s.methods(d.id)">{{d.id===0?'测 RFID 底层状态':'测试方法'}}</button>
<em :class="{bad:d.report.error}">{{d.report.error?'检测失败':'✓'}} {{d.driver}}.dll　{{d.report.version}}</em>
<details v-if="!d.report.error"><summary>{{d.report.detail}}</summary>
<small>{{d.report.names.join(' · ')}}<br>{{d.report.file}}<br>MSXFS 加载状态　{{d.report.msxfs?'已加载':'未加载'}}</small><small v-for="c in d.report.components" :key="c.lib">{{c.lib}}.dll · {{c.version}} · {{c.exports.join(" / ")}}</small>
<div class="inventory">
<strong>具名导出项 · {{d.report.symbols.entries.length}}</strong>
<div v-for="e in d.report.symbols.entries" :key="e.key">
<code>{{e.key}}</code><small>{{e.kind}} · {{!e.resolved?'未定位':called(d.report,e.key)?'本轮已调用':'已定位'}}</small>
</div></div></details>
<small v-else>{{d.report.error}}</small>
<small v-if="d.id===0">使用 IDCARDREADER 名称探测 RFIDCDev，不读取证件数据。</small>
<div class="method-group" v-if="d.report.test" style="clear:both">
<small v-if="d.report.test.error">{{d.report.test.error}}</small>
<small class="method-result" v-for="c in d.report.test.calls" :key="c.key">{{c.key}} → {{c.rc}} {{c.errorWords}}</small>
</div>
</template>
<small v-else>未取得驱动检测结果</small>
</div>
<div v-if="!direct">{{d.aliases}}<small>{{d.provider}}</small></div>
<template v-if="mock">
<em :class="{bad:d.fault}">●　{{d.fault?'离线':'就绪'}}</em>
<button :disabled="s.busy" @click="s.toggle(d.id)">{{d.fault?'恢复设备':'模拟离线'}}</button>
<button class="primary" :disabled="s.busy" @click="s.execute(d.id)">{{d.action}}</button>
</template>
<div v-else-if="!direct" class="found">
<select :aria-label="d.name" :disabled="s.busy" :value="selected(d)" @change="names[d.id]=($event.target as HTMLSelectElement).value">
<option v-for="n in d.aliases.split(' ')" :value="n">{{n}}{{d.found.includes(n)?' ✓':''}}</option>
</select>
<button class="primary" :disabled="s.busy" @click="s.status(d.id,selected(d))">查询状态</button>
<button :disabled="s.busy" @click="s.status(d.id,selected(d),'caps')">查询能力</button>
<button v-if="d.id<3" class="primary" :disabled="s.busy" @click="s.status(d.id,selected(d),'read')">{{['检查身份证字段','检测 IC 卡应答','扫码测试'][d.id]}}</button></div>
</article>
</section>
<aside><button v-if="s.data" :disabled="s.busy" @click="save">导出报告</button><button @click="s.logs=[]">清空</button>操作记录　{{s.busy?'处理中…':''}}
<pre aria-live="polite">{{s.logs.join('\n')}}</pre></aside>
</main>
</template>
<style scoped>
.inventory{max-height:215px;overflow:auto;background:#f2f6f8;padding:12px;margin:12px 0}
.inventory>div,.found,.tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.inventory>div{justify-content:space-between;border-bottom:1px solid #dce6ec;padding:6px}
article>div{min-width:0;overflow-wrap:anywhere}
.tools p{flex:1;min-width:250px}
p[role=status]{overflow-wrap:anywhere;color:#185963}
.modes{display:inline-flex;gap:4px;padding:5px;background:#dfe9ee;border-radius:12px;margin-bottom:20px}
.modes button{padding:12px 24px}
.modes button[aria-pressed=true]{background:white;color:#006558;font-weight:bold}
.refresh{float:right}
main{width:92%;max-width:1200px;margin:26px auto}
h1{font-size:26px;margin:0}p,small{color:#617686}small{display:block;margin-top:5px}
section,aside{background:white;border-radius:14px;overflow:hidden;border:1px solid #dce6ec}
article{display:grid;align-items:center;grid-template-columns:1fr 2fr 80px 95px 126px;padding:16px 20px;gap:8px;border-bottom:1px solid #edf1f4}
select{padding:8px;border:1px solid #ccc;margin-right:8px}.found{grid-column:3/-1;justify-content:flex-end}em{font-style:normal;color:#087561}.bad{color:#b84123}
button{cursor:pointer;background:transparent;color:#476579;border:0;padding:10px;border-radius:7px;font:inherit}
button:hover,.refresh{background:#e0ebef}.refresh,summary{cursor:pointer}aside button{margin-left:16px;float:right}
.primary{color:white;background:#007568}.primary:hover{background:#005c52}
button:disabled{opacity:.55;cursor:wait}
aside{margin-top:20px;padding:18px 22px;background:#132e43;color:white}
aside button{color:#9fc3d6;padding:0}aside button:hover{background:none;color:white}
pre{font:14px/1.8 Consolas,monospace;color:#a2ead9;white-space:pre-wrap;overflow:auto;height:100px;margin-bottom:0}
</style>
