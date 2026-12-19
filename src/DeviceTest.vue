<script setup lang="ts">
import {ref,reactive,computed,onMounted,onUnmounted,nextTick} from 'vue'
import {useConsole} from './store'
const s=useConsole()
const index=ref(0)
const aliases=reactive<Record<number,string>>({})
const modes=[['direct','广电运通直检'],['xfs','XFS 联调'],['mock','模拟操作']]
const d=computed(()=>s.data?.devices[index.value])
const current=computed(()=>s.keys[index.value])
const mock=computed(()=>s.data?.mode==='mock')
const alias=(id:number)=>{
  const dev=s.data!.devices[id]
  return aliases[id]||dev.found[0]||dev.aliases.split(' ')[0]
}
const labels:Record<string,string>={
  inspect:'检测驱动',open:'打开实例',version:'查询版本',status:'查询底层状态',close:'关闭实例',
  xfsStatus:'查询 XFS 状态',capabilities:'查询设备能力',read:'读取身份证字段',scan:'扫描条码',
  printTest:'打印 A4 测试页…',offline:'模拟离线',restore:'恢复设备'
}
const business=['read','read','scan','printTest','status']
const groups=computed(()=>{
  if(mock.value)return [{name:'模拟操作',actions:[business[index.value],'offline','restore']}]
  const direct={name:'驱动直连',actions:['inspect','open','version','status','close']}
  const xfs={name:'XFS',actions:['xfsStatus','capabilities',...(index.value<3?[business[index.value]]:[])]}
  const list=s.data?.mode==='xfs'?[xfs,direct]:[direct,xfs]
  if(index.value===3)list.push({name:'Windows',actions:['printTest']})
  return list
})
function label(action:string){
  if(action==='read'&&index.value===1)return mock.value?'读取 IC 卡':'读取 IC 卡应答'
  if(action==='read'&&mock.value)return '读取身份证'
  if(action==='status'&&mock.value)return '查询传感器'
  return labels[action]
}
const selected=ref('')
const method=(action:string)=>current.value+'.'+action
const result=(action:string)=>s.results[method(action)]
const response=computed(()=>result(selected.value))
const waiting=computed(()=>s.busy&&s.pending===method(selected.value)+'()')
function invoke(action:string){
  selected.value=action
  const useAlias=!mock.value&&['read','scan','xfsStatus','capabilities'].includes(action)
  return s.invoke(index.value,action,useAlias?alias(index.value):undefined)
}
function save(){
  const a=document.createElement('a')
  const report={time:new Date(),mode:s.data?.mode,logs:s.logs,results:s.results,devices:s.data?.devices}
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  a.download='GRG-I64P-'+s.data?.mode+'-report.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
onMounted(async()=>{
  if(!s.data)await s.refresh()
  await nextTick()
  if(s.data?.devices.length===5)window.terminal.ready()
})
onUnmounted(()=>{s.opened={};void window.grg.release()})
</script>
<template>
<main id="device-test">
  <div class="bar">
    <h1>设备测试</h1>
    <div class="modes">
      <button v-for="[key,text] in modes" :data-mode="key" :aria-pressed="s.data?.mode===key"
        :disabled="s.busy" @click="selected='';s.data?.mode!==key && s.refresh(key)">{{text}}</button>
    </div>
    <button :disabled="s.busy" @click="s.refresh()">刷新</button>
    <button :disabled="s.busy||!s.data" @click="save">导出报告</button>
  </div>
  <template v-if="s.data&&d">
    <div class="devices">
      <button v-for="dev in s.data.devices" :key="dev.id" :data-device="dev.id" :data-loaded="!!dev.report?.names" :aria-pressed="index===dev.id"
        :disabled="s.busy" @click="index=dev.id;selected=''">{{dev.name}}
        <small>{{mock?(dev.fault?'模拟离线':'模拟就绪'):s.opened[dev.id]?'实例已打开':dev.report?.error?'驱动加载异常':dev.report?.version||s.keys[dev.id]}}</small>
      </button>
    </div>
    <p v-if="mock">当前为模拟环境，所有数据均为测试数据，不访问硬件。</p>
    <template v-else>
      <p v-if="s.data.diagnostic">{{s.data.diagnostic}}</p>
      <p v-if="s.data.unavailable.length">无法读取注册表配置 {{s.data.unavailable.join('、')}}</p>
      <div class="bar">
        <label>XFS 逻辑名
          <select :disabled="s.busy" :value="alias(index)" @change="aliases[index]=($event.target as HTMLSelectElement).value">
            <option v-for="n in d.aliases.split(' ')" :value="n">{{n}}{{d.found.includes(n)?' ✓':''}}</option>
          </select>
        </label>
        <button data-batch :disabled="s.busy" @click="selected=s.data.mode==='direct'?'status':'capabilities';s.batch(s.data.devices.map(x=>alias(x.id)))">
          {{s.data.mode==='direct'?'全部设备 · 版本和状态':'全部设备 · XFS 状态和能力'}}
        </button>
      </div>
      <p>直连查询自动管理实例。手动打开后请关闭再做 XFS 联调。仅在空闲测试机使用，返回码请对照厂商文档。</p>
      <p v-if="index===0">身份证底层状态使用 RFIDCDev。XFS 读证只显示匹配字段名，不显示证件值。</p>
      <p v-if="index===1||index===2">XFS 读取等待 15 秒，响应只包含长度等摘要。</p>
    </template>
    <div class="workspace">
      <section>
        <div v-for="group in groups" :key="group.name">
          <h3>{{group.name}}</h3>
          <div class="row" v-for="action in group.actions" :key="action">
            <button class="action" :data-action="action" :disabled="s.busy" :aria-pressed="selected===action" @click="invoke(action)">
              {{label(action)}} <code>{{action}}()</code>
            </button>
            <button v-if="result(action)" class="history" :class="{error:!result(action).responded}" :disabled="s.busy" @click="selected=action">
              {{result(action).responded?'已返回':'错误'}} · {{result(action).elapsedMs}} ms
            </button>
          </div>
        </div>
      </section>
      <aside aria-live="polite">
        <div class="bar"><b>方法响应</b><small>{{s.busy?s.pending:response?.at}}</small></div>
        <code v-if="selected" class="example">await window.grg.{{method(selected)}}({{response?.alias?JSON.stringify(response.alias):''}})</code>
        <pre v-if="waiting">等待驱动返回…</pre>
        <p v-else-if="response?.error" class="failure">{{response.error}}</p>
        <pre v-if="response&&!waiting" data-response>{{JSON.stringify(response,null,2)}}</pre>
        <p v-else-if="!waiting">点击左侧功能查看响应。点击耗时可回看上次结果。</p>
      </aside>
    </div>
    <details v-if="d.report"><summary>{{d.driver}}.dll · {{d.report.error||d.report.detail}}</summary>
      <pre>{{JSON.stringify(d.report,null,2)}}</pre>
    </details>
  </template>
  <div class="bar"><h3>操作记录</h3><button :disabled="s.busy" @click="s.clear()">清空记录</button></div>
  <pre class="log">{{s.logs.join('\n')||s.pending||'暂无记录'}}</pre>
</main>
</template>
<style scoped>
main{width:92%;max-width:1320px;margin:22px auto}
.bar,.row,.modes{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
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
summary{cursor:pointer}details{margin:12px 0}.log{max-height:150px}
</style>
