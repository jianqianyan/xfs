import {bridgeEnv,locations,registryRoots,type Locations} from './paths'
import {fork,type ChildProcess} from 'node:child_process'
import {cwd,execPath,worker,direct} from './bridge'
import {devices,type NativeAction,type NativeResult} from './devices'
export function createSdk(getPaths?:()=>Locations){
  let automatic:Promise<Locations>|undefined
  function paths(){
    if(getPaths)return getPaths()
    return automatic??=registryRoots().then(roots=>locations(undefined,roots).get())
  }
  const children=new Map<number,ChildProcess>()
  let running=false
  function release(id:number){
    const child=children.get(id)
    children.delete(id)
    if(child?.connected)child.disconnect()
  }
  function dispose(){for(const id of children.keys())release(id)}
  async function native(id:number,op:NativeAction){
    let child=children.get(id)
    if(child&&op==='open')return {opened:true,calls:[],message:'实例已打开，继续复用'}
    if(!child){
      if(op==='close')return {opened:false,calls:[],message:'当前没有打开的实例'}
      const {driver,logical}=devices[id]
      child=fork(worker,[driver,'--session',logical],{
        cwd,execPath,env:bridgeEnv(await paths()),execArgv:[],silent:true,windowsHide:true
      })
      children.set(id,child)
      child.stdout?.resume()
      child.stderr?.resume()
      const remove=()=>{if(children.get(id)===child)children.delete(id)}
      child.on('exit',remove)
      child.on('error',remove)
    }
    const proc=child
    try{
      const data=await new Promise<NativeResult>((resolve,reject)=>{
        const timeout=setTimeout(()=>{fail(Error('驱动响应超时'));proc.kill()},op==='iInit'||op==='iReadTrack'?30000:10000)
        function cleanup(){
          clearTimeout(timeout)
          proc.off('message',reply)
          proc.off('exit',exit)
          proc.off('error',fail)
        }
        function fail(error:Error){cleanup();reject(error)}
        function exit(code:number|null){fail(Error('驱动进程退出 '+code))}
        function reply(msg:any){
          cleanup()
          if(msg.error||msg.data?.action!==op)reject(Error(msg.error||'驱动响应异常'))
          else resolve(msg.data)
        }
        proc.once('message',reply)
        proc.once('exit',exit)
        proc.once('error',fail)
        proc.send(op,err=>{if(err)fail(err)})
      })
      if(!data.opened)release(id)
      return data
    }catch(error){release(id);throw error}
  }
  async function call(id:number,action:string){
    if(!Number.isInteger(id)||!devices[id])throw Error('未知设备')
    if(running)throw Error('设备操作执行中，请稍后再试')
    running=true
    try{
      if(action==='inspect')return await direct(id,await paths())
      if(action==='open'||action==='close'||action==='version'||action==='status'||
        (id===0&&(action==='iInit'||action==='iReadTrack'))){
        if(action!=='close'&&id<2&&children.has(1-id))throw Error('身份证和 IC 卡共用 RFIDCDev，请先关闭另一实例')
        return await native(id,action)
      }
      throw Error('该设备不支持此操作')
    }finally{running=false}
  }
  return {call,dispose,inUse:()=>running||children.size>0}
}
