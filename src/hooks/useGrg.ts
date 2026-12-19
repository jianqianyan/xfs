import {computed,getCurrentScope,onScopeDispose,reactive,readonly,ref,shallowReactive} from 'vue'
import {devices,operations,type DeviceKey,type GrgApi,type Operation,type Reply} from '../../desktop/devices'

export function createGrgController(api:GrgApi){
  const pending=ref('')
  const busy=ref(false)
  const opened=reactive<Partial<Record<DeviceKey,boolean>>>({})
  const results=shallowReactive<Record<string,Reply>>({})
  const logs=ref<string[]>([])
  let queue=Promise.resolve()
  let waiting=0
  function enqueue<T>(name:string,task:()=>Promise<T>):Promise<T>{
    waiting++
    busy.value=true
    const result=queue.then(async()=>{
      pending.value=name
      try{return await task()}
      finally{pending.value='';busy.value=--waiting>0}
    })
    queue=result.then(()=>{},()=>{})
    return result
  }
  function invoke<A extends Operation>(device:DeviceKey,action:A):Promise<Reply<A>>{
    const key=device+'.'+action
    return enqueue(key,async()=>{
      const start=Date.now()
      let result:Reply<A>
      try{
        const methods=api[device] as Partial<Record<Operation,()=>Promise<Reply>>>
        const call=methods[action] as (()=>Promise<Reply<A>>)|undefined
        if(!call)throw Error('设备不支持该方法')
        result=await call()
      }catch(error){
        result={mode:'direct',device,action,responded:false,error:String(error),elapsedMs:Date.now()-start}
      }
      if(result.responded&&'opened' in result.data)opened[device]=result.data.opened
      if(!result.responded&&action!=='inspect')opened[device]=false
      // Keep raw bytes only in the direct return value, never the shared history.
      if(action==='iReadTrack'&&result.responded&&'calls' in result.data){
        const calls=result.data.calls.map(({rawHex,...summary})=>summary)
        results[key]={...result,data:{...result.data,calls}}
      }else results[key]=result
      const detail=!result.responded?result.error:'calls' in result.data?
        result.data.calls.map(c=>c.key+'='+c.rc).join(' / ')||result.data.message:result.data.version
      logs.value=[new Date().toLocaleTimeString()+' · '+key+' · '+detail+' · '+result.elapsedMs+' ms',...logs.value].slice(0,100)
      return result
    })
  }
  function bind(key:DeviceKey){
    const run=<A extends Operation>(op:A)=>invoke(key,op)
    return {
      inspect:()=>run('inspect'),open:()=>run('open'),version:()=>run('version'),
      status:()=>run('status'),close:()=>run('close'),
      isOpen:computed(()=>!!opened[key])
    }
  }
  function clear(){
    for(const k of Object.keys(results))delete results[k]
    logs.value=[]
  }
  function release(){
    return enqueue('release',async()=>{
      try{await api.release()}finally{for(const d of devices)opened[d.key]=false}
    })
  }
  const inspectAll=()=>Promise.all(devices.map(d=>invoke(d.key,'inspect')))
  const checkAll=()=>Promise.all(devices.flatMap(d=>[invoke(d.key,'version'),invoke(d.key,'status')]))
  return {
    idCard:{
      ...bind('idCard'),
      iInit:()=>invoke('idCard','iInit'),
      iReadTrack:()=>invoke('idCard','iReadTrack')
    },icCard:bind('icCard'),scanner:bind('scanner'),
    printer:bind('printer'),sensors:bind('sensors'),
    busy:readonly(busy),pending:readonly(pending),results:readonly(results),logs:readonly(logs),
    inspectAll,checkAll,clear,release,devices,operations
  }
}

let shared:ReturnType<typeof createGrgController>|undefined
let users=0
export function useGrg(){
  const controller=shared??=createGrgController(window.grg)
  if(getCurrentScope()){
    users++
    onScopeDispose(()=>{
      if(--users===0)void controller.release().catch(console.error)
    })
  }
  return controller
}
// App navigation observes the queue without keeping a device session open.
export const grgBusy=computed(()=>!!(shared??=createGrgController(window.grg)).busy.value)
