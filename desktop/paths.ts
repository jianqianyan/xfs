import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {devices} from './devices'

export type Kind='driver'|'dunite'
type Overrides=Partial<Record<Kind,string>>
export type Locations=Record<Kind,{dir:string;source:string;found:boolean}>

// Read machine-wide install records in both registry views, without shell interpolation.
export async function registryRoots():Promise<Record<Kind,string[]>>{
  const roots={driver:[] as string[],dunite:[] as string[]}
  const script= String.raw`
    [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
    foreach($base in 'HKLM:\SOFTWARE\WOW6432Node','HKLM:\SOFTWARE'){
      Get-ItemProperty "$base\Microsoft\Windows\CurrentVersion\Uninstall\*" -ErrorAction SilentlyContinue |
        Where-Object { $_.DisplayName -match '^(GRG XFS SP|GRGDevDriver|Dunite)' -and $_.InstallLocation } |
        Sort-Object InstallDate -Descending |
        ForEach-Object { if($_.DisplayName -match '^Dunite'){'dunite='+$_.InstallLocation}else{'driver='+$_.InstallLocation} }
    }
    exit 0`
  try{
    const exe=path.join(process.env.SystemRoot!,'System32','WindowsPowerShell','v1.0','powershell.exe')
    const {stdout}=await promisify(execFile)(exe,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:5000})
    for(const line of stdout.split(/\r?\n/)){
      if(line.startsWith('driver='))roots.driver.push(line.slice(7))
      if(line.startsWith('dunite='))roots.dunite.push(line.slice(7))
    }
  }catch{ /* Limited accounts may have PowerShell disabled. */ }
  return roots
}
function valid(kind:Kind,dir:string){
  const names=kind==='driver'?devices.map(d=>d.driver+'.dll'):['DevBaseDll.dll']
  return /^[a-z]:[\\/]/i.test(dir)&&names.some(file=>{
    try{return fs.statSync(path.join(dir,file)).isFile()}catch{return false}
  })
}
export function locations(file:string|undefined,roots:Record<Kind,string[]>){
  let overrides:Overrides={}
  if(file){
    try{
      const data=JSON.parse(fs.readFileSync(file,'utf8'))
      for(const key of ['driver','dunite'] as const){
        if(typeof data?.[key]==='string')overrides[key]=data[key]
      }
    }catch{ /* Missing or malformed preferences use discovery. */ }
  }
  function find(kind:Kind){
    const sub=kind==='driver'?'GRGDevDriver':'bin'
    const manual=overrides[kind]
    if(manual&&valid(kind,manual))return {dir:manual,source:'手动配置',found:true}
    for(const root of new Set(roots[kind])){
      for(const dir of [path.join(root,sub),root]){
        if(valid(kind,dir))return {dir,source:'注册表',found:true}
      }
    }
    const bases=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.ProgramW6432].filter(Boolean) as string[]
    const defaults=bases.map(base=>path.join(base,'GrgBanking',kind==='driver'?sub:'Dunite/bin'))
    if(kind==='dunite')defaults.unshift('C:\\GrgBanking\\Dunite\\bin')
    const found=defaults.find(dir=>valid(kind,dir))
    return {dir:found||defaults[0],source:found?'默认目录':'未找到',found:!!found}
  }
  const resolve=():Locations=>({driver:find('driver'),dunite:find('dunite')})
  let current=resolve()
  function save(kind:Kind,dir?:string){
    if(!file)throw Error('配置文件不可用')
    if(dir!==undefined&&!valid(kind,dir))throw Error(kind==='driver'?'请选择包含设备 DLL 的 GRGDevDriver 目录':'请选择包含 DevBaseDll.dll 的 Dunite bin 目录')
    const next={...overrides,[kind]:dir}
    fs.writeFileSync(file+'.tmp',JSON.stringify(next,null,2),'utf8')
    fs.renameSync(file+'.tmp',file)
    overrides=next
    current=resolve()
    return current
  }
  return {get:()=>current,save}
}
export function bridgeEnv(paths:Locations){
  return {...process.env,GRG_DRIVER_DIR:paths.driver.dir,GRG_DUNITE_DIR:paths.dunite.found?paths.dunite.dir:''}
}
