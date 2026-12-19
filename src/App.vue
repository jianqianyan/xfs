<script setup lang="ts">
import {reactive,computed,onMounted,nextTick} from 'vue'
import {useConsole} from './store'
const names=reactive<Record<number,string>>({})
const s=useConsole()
const direct=computed(()=>s.data?.mode==='direct')
const mock=computed(()=>s.data?.mode==='mock')
function save(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({time:new Date(),scope:'驱动检测，未验证硬件',devices:s.data?.devices.map(d=>({name:d.name,result:d.report??'未确认接口'}))},null,2)],{type:'application/json'}))
  a.download='GRG-I64P-report.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
onMounted(async()=>{
  await s.refresh()
  await nextTick()
  if(s.data?.devices.length===5)window.terminal.ready()
})
</script>
<template>
<header><b>I64P</b>　 /　 设备调试台 <span>{{direct?'广电运通 · 驱动直检':mock?'模拟环境':s.data?'XFS 只读检测':'连接中'}}</span></header>
<main>
<button class="refresh" :disabled="s.busy" @click="s.refresh">↻　{{direct?'重新检测':'刷新配置'}}</button>
<h1>{{direct?'广电运通 I64P 驱动检测':'终端设备'}}</h1>
<p v-if="direct">仅验证本机驱动，不代表设备在线。✓ 表示已加载并定位接口。方法测试仅用于空闲测试机，调用约定未经厂商确认。返回码需结合厂商文档判读。</p>
<p>{{mock?'所有操作使用测试数据，不会访问真实硬件。':s.data?.diagnostic}}</p>
<p v-if="s.data?.unavailable.length">未找到或无法读取 {{s.data.unavailable.join('、')}} 的 XFS 配置</p>
<section>
<article v-for="d in s.data?.devices" :key="d.id">
<strong>{{d.name}}</strong>
<div v-if="direct" style="grid-column:2/-1">
<template v-if="d.report">
<button class="primary" style="float:right" :disabled="s.busy" @click="s.methods(d.id)">{{d.id===0?'测 RFID 底层状态':'测试方法'}}</button>
<em :class="{bad:d.report.error}">{{d.report.error?'检测失败':'✓'}} {{d.driver}}.dll　{{d.report.version}}</em>
<details v-if="!d.report.error"><summary>{{d.report.detail}}</summary>
<small>{{d.report.names.join(' · ')}}<br>{{d.report.file}}<br>MSXFS 加载状态　{{d.report.msxfs?'已加载':'未加载'}}</small><small v-for="c in d.report.components" :key="c.lib">{{c.lib}}.dll · {{c.version}} · {{c.exports.join(" / ")}}</small></details>
<small v-else>{{d.report.error}}</small>
<small v-if="d.id===0">使用 IDCARDREADER 名称探测 RFIDCDev，不读取证件数据。</small>
<div v-if="d.report.test" style="clear:both">
<small v-if="d.report.test.error">{{d.report.test.error}}</small>
<small v-for="c in d.report.test.calls" :key="c.key">{{c.key}} → {{c.rc}} {{c.errorWords}}</small>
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
<select :aria-label="d.name" :value="names[d.id]||d.found[0]||d.aliases.split(' ')[0]" @change="names[d.id]=($event.target as HTMLSelectElement).value">
<option v-for="n in d.aliases.split(' ')" :value="n">{{n}}{{d.found.includes(n)?' ✓':''}}</option>
</select>
<button class="primary" :disabled="s.busy" @click="s.status(d.id,names[d.id]||d.found[0]||d.aliases.split(' ')[0])">查询状态</button></div>
</article>
</section>
<aside><button v-if="direct" @click="save">导出报告</button><button @click="s.logs=[]">清空</button>操作记录　{{s.busy?'处理中…':''}}
<pre aria-live="polite">{{s.logs.join('\n')}}</pre></aside>
</main>
</template>
<style>
body{font:14px "Microsoft YaHei",sans-serif;color:#193248;background:#f2f6f8}
header{background:#132e43;color:white;padding:18px 5%;font-size:16px}
b{letter-spacing:2px;color:#65e2c9}span{float:right;font-size:14px;color:#96efda}
main{width:92%;max-width:1200px;margin:26px auto}
h1{font-size:26px;margin:0}p,small{color:#617686}small{display:block;margin-top:5px}
section,aside{background:white;border-radius:14px;overflow:hidden;border:1px solid #dce6ec}
article{display:grid;align-items:center;grid-template-columns:1fr 2fr 80px 95px 126px;padding:16px 20px;gap:8px;border-bottom:1px solid #edf1f4}
select{padding:8px;border:1px solid #ccc;margin-right:8px}.found{grid-column:3/-1}em{font-style:normal;color:#087561}.bad{color:#b84123}
button{cursor:pointer;background:transparent;color:#476579;border:0;padding:10px;border-radius:7px;font:inherit}
button:hover,.refresh{background:#e0ebef}.refresh,summary{cursor:pointer}aside button{margin-left:16px;float:right}
.primary{color:white;background:#007568}.primary:hover{background:#005c52}
button:disabled{opacity:.55;cursor:wait}
aside{margin-top:20px;padding:18px 22px;background:#132e43;color:white}
aside button{color:#9fc3d6;padding:0}aside button:hover{background:none;color:white}
pre{font:14px/1.8 Consolas,monospace;color:#a2ead9;white-space:pre-wrap;overflow:auto;height:100px;margin-bottom:0}
</style>

