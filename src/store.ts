import {defineStore} from 'pinia'
import {ref} from 'vue'
import type {Terminal} from '../desktop/service'
declare global {interface Window {terminal:Terminal & {ready():void}}}
export const useConsole=defineStore('devices',()=>{
  const data=ref<Awaited<ReturnType<Terminal['snapshot']>>>()
  const logs=ref<string[]>([])
  const busy=ref(false)
  const pending=ref('')
  const results=ref<Record<string,any>>({})
  const opened=ref<Record<number,boolean>>({})
  function log(message:string){
    logs.value=[new Date().toLocaleTimeString()+'   '+message,...logs.value].slice(0,100)
  }
  async function run(label:string,task:()=>Promise<void>){
    if(busy.value)return
    busy.value=true
    pending.value=label
    try{await task()}
    catch(error){log(String(error))}
    finally{busy.value=false;pending.value=''}
  }
  const refresh=(mode?:string)=>run('正在检查环境',async()=>{
    if(mode){
      data.value=undefined
      results.value={}
      opened.value={}
      logs.value=[]
    }
    data.value=await window.terminal.snapshot(mode)
    log('已刷新设备配置')
  })
  const keys=['idCard','icCard','scanner','printer','sensors'] as const
  async function request(id:number,action:string,alias?:string){
    const key=keys[id]
    const label=key+'.'+action
    pending.value=label+'()'
    const start=Date.now()
    let result
    try{
      const device:Record<string,(name?:string)=>Promise<any>>=window.grg[key]
      result=await device[action](alias)
      if(typeof result.data?.offline==='boolean')data.value!.devices[id].fault=result.data.offline
    }catch(error){result={responded:false,error:String(error),elapsedMs:Date.now()-start}}
    if(typeof result.data?.opened==='boolean')opened.value[id]=result.data.opened
    if(!result.responded&&['open','close','version','status'].includes(action))opened.value[id]=false
    if(action==='inspect'&&result.responded)data.value!.devices[id].report=result.data
    results.value[label]={...result,alias,at:new Date().toLocaleTimeString()}
    const codes=result.data?.calls?.map((c:any)=>c.key+'='+c.rc).join(' / ')
    log(label+' · '+(result.error||codes||'已返回')+' · '+result.elapsedMs+' ms')
  }
  function invoke(id:number,action:string,alias?:string){
    return run(action,()=>request(id,action,alias))
  }
  const batch=(aliases:string[])=>run('按顺序检测',async()=>{
    for(const device of data.value!.devices){
      const actions=data.value!.mode==='direct'?['version','status']:['xfsStatus','capabilities']
      for(const action of actions)await request(device.id,action,aliases[device.id])
    }
  })
  function clear(){results.value={};logs.value=[]}
  return {keys,results,opened,pending,batch,invoke,data,logs,busy,refresh,clear}
})
