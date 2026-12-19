import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {profiles} from './registry'
const run=promisify(execFile)
export async function probe(id?:number,name?:string,operation='status'){
  if(!['status','caps','read'].includes(operation)||operation==='read'&&![0,1,2].includes(id??-1))throw Error('无效的 XFS 操作')
  const packaged=process.versions.electron && __dirname.includes('app.asar')
  const root=packaged?process.resourcesPath:path.resolve(__dirname,'..')
  const cwd=path.join(root,'bridge')
  const args=[path.join(root,packaged?'bridge':'out','worker.js')]
  if(id!==undefined){
    if(!Number.isInteger(id)||!name||!profiles[id]?.[1].split(' ').includes(name))throw Error('无效设备')
    args.push(name,String([201,201,1501,101,801][id]),operation,String(id))
  }
  const {stdout}=await run(path.join(cwd,'package/bin/node.exe'),args,{cwd,windowsHide:true,timeout:operation==='read'?30000:20000})
  const response=JSON.parse(stdout.trim().split('\n').pop()!)
  if(response.error)throw Error(response.error)
  return response.value
}
export const drivers=['GrgSp_PhyIdcCRTRF','RFIDCDev','BarcodeScannerDev','SysPrinterDev','IOSignalCtrBoardDev']
export async function direct(id:number,methods=false){
  const driver=methods&&id===0?drivers[1]:drivers[id]
  if(!Number.isInteger(id)||!driver)throw Error('未确认独立驱动接口')
  const root=process.versions.electron&&__dirname.includes('app.asar')?process.resourcesPath:path.resolve(__dirname,'..')
  const cwd=path.join(root,'bridge')
  const res=await run(path.join(cwd,'package/bin/node.exe'),['direct.cjs',driver,...(methods?['--methods',id===1?'ICCardReader':'']:[])],{cwd,windowsHide:true,timeout:10000})
    .catch(e=>{if(e.stdout)return {stdout:String(e.stdout)};throw Error(e.killed?'检测超时':'子进程异常 '+e.code)})
  const data=JSON.parse(res.stdout.trim().split('\n').pop()!)
  if(data.error||data.name!==driver)throw Error(data.error||'驱动响应异常')
  return data
}
