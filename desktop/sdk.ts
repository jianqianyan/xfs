import {fork,type ChildProcess} from 'node:child_process'
import path from 'node:path'
import {drivers,direct,probe} from './bridge'
import {profiles} from './registry'

export type NativeAction='open'|'close'|'version'|'status'
export interface NativeResult{
  name:string
  logical:string
  action:NativeAction
  opened:boolean
  calls:{key:string;rc:boolean|number|string;errorWords?:number[];version?:string;outputWritten?:boolean}[]
}
export function createSdk(print:()=>Promise<string>){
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
      const root=process.versions.electron&&__dirname.includes('app.asar')?process.resourcesPath:path.resolve(__dirname,'..')
      const cwd=path.join(root,'bridge')
      child=fork(path.join(cwd,'direct.cjs'),[drivers[id===0?1:id],'--session',id===1?'ICCardReader':''],{
        cwd,execPath:path.join(cwd,'package/bin/node.exe'),execArgv:[],silent:true,windowsHide:true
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
        const timeout=setTimeout(()=>{fail(Error('驱动响应超时'));proc.kill()},10000)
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
  async function call(id:number,action:string,alias?:string){
    if(!Number.isInteger(id)||!profiles[id])throw Error('未知设备')
    if(running)throw Error('设备操作执行中，请稍后再试')
    running=true
    try{
      const logical=alias??profiles[id][1].split(' ')[0]
      if(['read','scan','xfsStatus','capabilities','printTest'].includes(action)&&
          (children.has(id)||(id<2&&children.has(1-id))))throw Error('请先关闭该设备的直连实例')
      switch(action){
        case 'open':case 'close':case 'version':case 'status':return await native(id,action)
        case 'inspect':return await direct(id)
        case 'xfsStatus':return await probe(id,logical,'status')
        case 'capabilities':return await probe(id,logical,'caps')
        case 'read':if(id===0||id===1)return await probe(id,logical,'read');break
        case 'scan':if(id===2)return await probe(id,logical,'read');break
        case 'printTest':if(id===3)return await print();break
      }
      throw Error('该设备不支持此操作')
    }finally{running=false}
  }
  return {call,dispose}
}
