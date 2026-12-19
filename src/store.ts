import {defineStore} from 'pinia'
import {ref} from 'vue'
import type {Terminal} from '../desktop/service'
declare global {interface Window {terminal:Terminal & {ready():void}}}
export const useConsole=defineStore('devices',()=>{
  const data=ref<Awaited<ReturnType<Terminal['snapshot']>>>()
  const logs=ref<string[]>([])
  const busy=ref(false)
  async function run(task:()=>Promise<string>){
    if(busy.value)return
    busy.value=true
    let message=''
    try{message=await task()}
    catch(error){message=String(error)}
    finally{busy.value=false}
    logs.value=[new Date().toLocaleTimeString()+'   '+message,...logs.value].slice(0,50)
  }
  async function load(){data.value=await window.terminal.snapshot()}
  const refresh=()=>run(async()=>{await load();return data.value?.mode==='direct'?'驱动已加载 '+data.value.devices.filter(d=>d.report?.names).length+'/5，未验证实际硬件操作':'已刷新设备配置'})
  const switchMode=(mode:string)=>run(async()=>{
    data.value=undefined
    logs.value=[]
    data.value=await window.terminal.snapshot(mode)
    return '已切换测试环境，模拟状态已重置'
  })
  const execute=(id:number)=>run(async()=>data.value!.devices[id].action+'   '+JSON.stringify(await window.terminal.execute(id)))
  const toggle=(id:number)=>run(async()=>{
    const device=data.value!.devices[id]
    await window.terminal.fault(id,!device.fault)
    await load()
    return device.name+(device.fault?' 已恢复':' 已模拟离线')
  })
  const status=(id:number,name:string)=>run(async()=>name+' '+JSON.stringify(await window.terminal.status(id,name)))
  const methods=(id:number)=>run(async()=>{
    const d=data.value!.devices[id]
    d.report.test=undefined
    try{
      const result=await window.terminal.methods(id)
      d.report.test=result
      return d.name+' · '+result.calls.map((c:{key:string,rc:unknown})=>c.key+'='+c.rc).join(' / ')
    }catch(e){d.report.test={error:String(e)};throw e}
  })
  return {switchMode,methods,status,data,logs,busy,refresh,execute,toggle}
})
