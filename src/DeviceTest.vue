<script setup lang="ts">
import {ref,computed,onMounted,nextTick,watch} from 'vue'
import {useGrg} from './hooks/useGrg'
import {idOperations,type DeviceKey,type Operation} from '../desktop/devices'

import type {Kind,Locations} from '../desktop/paths'
const locations=ref<Locations|null>(null)
const pathError=ref('')
const changing=ref(false)
const folders={driver:'设备驱动',dunite:'Dunite 依赖'}
async function changePath(kind:Kind,action:'choose'|'reset'){
  changing.value=true
  pathError.value=''
  try{
    const next=await window.terminal.paths(kind,action)
    if(!next)return
    locations.value=next
    grg.clear()
    selected.value='inspect'
    await grg.inspectAll()
  }catch(e){pathError.value=e instanceof Error?e.message:String(e)}
  finally{changing.value=false}
}
const grg=useGrg()
const {devices,operations,results,busy,logs,pending}=grg
const index=ref(0)
const device=computed(()=>devices[index.value])
const labels:Record<Operation,string>={
  iInit:'初始化阅读器',iReadTrack:'读取数据',inspect:'检测驱动',open:'打开实例',version:'查询驱动版本',status:'查询底层状态',close:'关闭实例'
}
const selected=ref<Operation>('inspect')
const method=(action:Operation)=>device.value.key+'.'+action
const result=(action:Operation)=>results[method(action)]
const response=computed(()=>result(selected.value))
const waiting=computed(()=>pending.value===method(selected.value))
function inspection(key:DeviceKey){
  const res=results[key+'.inspect']
  return res?.responded&&'version' in res.data?res.data:undefined
}
const rawHex=ref<string[]>()
const revealed=ref(false)
watch([index,selected,busy],()=>{
  if(busy.value||index.value!==0||selected.value!=='iReadTrack'){
    rawHex.value=undefined
    revealed.value=false
  }
},{flush:'sync'})
async function invoke(action:Operation){
  selected.value=action
  if(action==='iReadTrack'){
    const reply=await grg.idCard.iReadTrack()
    if(reply.responded)rawHex.value=reply.data.calls.find(c=>c.key==='iReadTrack')?.rawHex
  }else if(action==='iInit')await grg.idCard.iInit()
  else await grg[device.value.key][action]()
}
function save(){
  const a=document.createElement('a')
  const report={time:new Date(),mode:'direct',paths:locations.value,logs:logs.value,results,devices}
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  a.download='GRG-I64P-direct-report.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
onMounted(async()=>{
  const scan=grg.inspectAll()
  locations.value=await window.terminal.paths()
  await scan
  await nextTick()
  window.terminal.ready()
})
</script>
<template>
<main id="device-test">
  <div class="bar">
    <h1>设备测试 · 驱动直连</h1>
    <button :disabled="busy" @click="selected='inspect';grg.inspectAll()">检测全部驱动</button>
    <button data-batch :disabled="busy" @click="selected='status';grg.checkAll()">全部版本与状态</button>
    <button :disabled="busy" @click="grg.release()">释放所有实例</button>
    <button :disabled="busy" @click="save">导出报告</button>
  </div>
  <details v-if="locations" data-paths :open="!locations.driver.found||!locations.dunite.found">
    <summary>驱动路径设置 · {{locations.driver.source}} / {{locations.dunite.source}}</summary>
    <p>请先释放所有实例，只选择可信的厂商安装目录。更改后会清空当前记录并重新检测。</p>
    <div class="row" v-for="(label,kind) in folders" :key="kind">
      <div class="folder"><b>{{label}} · {{locations[kind].source}}</b>
        <small>{{locations[kind].dir}}</small></div>
      <button :disabled="busy||changing" @click="changePath(kind,'choose')">选择目录</button>
      <button :disabled="busy||changing" @click="changePath(kind,'reset')">恢复自动</button>
    </div>
    <p v-if="pathError" class="error" role="alert">{{pathError}}</p>
  </details>
  <div class="devices">
    <button v-for="(dev,i) in devices" :key="dev.key" :data-device="i" :data-loaded="!!inspection(dev.key)"
      :aria-pressed="index===i" :disabled="busy" @click="index=i;selected='inspect'">
      {{dev.label}}
      <small>{{grg[dev.key].isOpen.value?'实例已打开':inspection(dev.key)?.version||(results[dev.key+'.inspect']?'检测失败':'待检测')}}</small>
    </button>
  </div>
  <p>查询时自动打开并释放实例。手动打开后可连续查询，离开测试页时自动释放。仅在空闲测试机上使用。</p>
  <div class="workspace">
    <section>
      <h3>{{device.label}}</h3>
      <p>{{device.driver}}.dll · {{device.logical}}</p>
      <div class="row" v-for="action in (index===0?idOperations:operations)" :key="action">
        <button class="action" :data-action="action" :disabled="busy" :aria-pressed="selected===action" @click="invoke(action)">
          {{labels[action]}} <code>{{action}}()</code>
        </button>
        <button v-if="result(action)" class="history" :class="{error:!result(action).responded}" :disabled="busy" @click="selected=action">
          {{result(action).responded?'已返回':'错误'}} · {{result(action).elapsedMs}} ms
        </button>
      </div>
      <p v-if="index===0">iInit 自动打开实例。核对返回码后再用 iReadTrack 查看各段长度和原始字节，暂不解析身份字段。测试结束请关闭实例。</p>
      <p v-if="index<2">身份证与 IC 卡共用驱动，请先关闭另一实例。状态查询不读取证件或卡片内容。</p>
      <p v-if="index===2">当前可查询扫码器版本和状态，尚未接入扫码指令。</p>
      <p v-if="index===3">当前可查询打印机版本和状态，不会发送打印任务。</p>
      <p>点击耗时回看最近一次结果。已返回仅说明取得响应，请结合厂商返回码判断设备状态。</p>
    </section>
    <aside aria-live="polite">
      <div class="bar"><b>方法响应</b><small>{{busy?pending:'直连'}}</small></div>
      <code class="example">const grg = useGrg()<br>await grg.{{method(selected)}}()</code>
      <pre v-if="waiting">等待驱动返回…</pre>
      <pre v-else-if="response" data-response :class="{failure:!response.responded}">{{JSON.stringify(response,null,2)}}</pre>
      <p v-else>点击左侧功能查看响应。</p>
      <div v-if="rawHex&&response&&selected==='iReadTrack'&&!waiting" class="raw">
        <button data-toggle-raw :aria-expanded="revealed" @click="revealed=!revealed">
          {{revealed?'隐藏':'查看'}}原始数据 · rawHex
        </button>
        <p>每段 128 字节，含补零。可能含个人信息，不随报告导出。</p>
        <pre v-if="revealed" data-raw>{{JSON.stringify({rawHex},null,2)}}</pre>
      </div>
    </aside>
  </div>
  <div class="bar"><h3>操作记录</h3><button :disabled="busy" @click="rawHex=undefined;revealed=false;grg.clear()">清空记录</button></div>
  <pre class="log">{{logs.join('\n')||'暂无记录'}}</pre>
</main>
</template>
<style scoped>
main{width:92%;max-width:1320px;margin:22px auto}
.bar,.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
h1,h3,b{margin:0 auto 0 0}h1{font-size:24px}h3{font-size:15px;padding:10px 0}
button,select{padding:10px 14px;border:1px solid #d6e2e9;border-radius:8px;background:white;color:#22475f;font:inherit;cursor:pointer}
button:hover,button[aria-pressed=true]{background:#08756a;color:white}
button:disabled{cursor:wait;opacity:.65}
.devices{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:18px 0}
.devices button{text-align:left;font-weight:bold}
small{display:block;font-weight:400;font-size:13px;margin-top:4px}
p{color:#476579;font-size:14px;margin:9px 0}
.workspace{display:grid;grid-template-columns:minmax(370px,46%) 1fr;gap:16px;margin:16px 0}
section,aside,details,.log{background:white;padding:14px 20px;border:1px solid #dce6ec;border-radius:14px;min-width:0}
.row{margin-bottom:5px}
.action{flex:1;display:flex;align-items:center;justify-content:space-between;gap:6px}
code{font-size:13px}
.history{padding:9px 4px;font-size:13px;color:#096752;border:none}
.error{color:#a53726}aside .failure{color:#ffbba6}
aside{background:#112e41;color:white;align-self:start;position:sticky;top:12px;min-height:260px}
aside p,aside small{color:#accbd9}
.example{display:block;color:#65e2c9;padding:14px 0;overflow-wrap:anywhere}
pre{white-space:pre-wrap;overflow-wrap:anywhere;overflow:auto;max-height:390px;font:14px/1.65 Consolas,monospace;margin:0}
.raw{margin-top:12px}.raw pre{max-height:240px;color:#65e2c9}
.folder{flex:1;overflow-wrap:anywhere}
summary{cursor:pointer}details{margin:12px 0}.log{max-height:150px}
</style>
