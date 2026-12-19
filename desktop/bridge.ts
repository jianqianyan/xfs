import {bridgeEnv,type Locations} from './paths'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {devices,type Inspection} from './devices'
const run=promisify(execFile)
const root=process.versions.electron&&__dirname.includes('app.asar')?process.resourcesPath:path.resolve(__dirname,'..')
export const cwd=path.join(root,'bridge')
export const execPath=path.join(cwd,'package/bin/node.exe')
export const worker=path.join(cwd,'direct.cjs')
export async function direct(id:number,paths:Locations):Promise<Inspection>{
  const driver=devices[id]?.driver
  if(!Number.isInteger(id)||!driver)throw Error('未知设备')
  const res=await run(execPath,[worker,driver],{cwd,env:bridgeEnv(paths),windowsHide:true,timeout:10000})
    .catch(e=>{if(e.stdout)return {stdout:String(e.stdout)};throw Error(e.killed?'检测超时':'子进程异常 '+e.code)})
  const data=JSON.parse(res.stdout.trim().split('\n').pop()!)
  if(data.error||data.name!==driver)throw Error(data.error||'驱动响应异常')
  return data
}
