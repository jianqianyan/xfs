import {probe,direct,drivers} from './bridge'
import {inspect,match,profiles} from './registry'
import {setTimeout as delay} from 'node:timers/promises'

export const actions=['读取身份证','读取 IC 卡','扫描二维码','打印测试页','查询传感器'] as const
export function createService(mode=process.env.DEVICE_MODE ?? 'mock'){
  if(mode!=='mock' && mode!=='xfs' && mode!=='direct') throw Error('DEVICE_MODE 仅支持 mock、direct 和 xfs')
  const faults=new Set<number>()
  const busy=new Set<number>()
  let pages=0
  function validate(id:number){
    if(mode!=='mock') throw Error('只读检测模式')
    if(!Number.isInteger(id)||!profiles[id]) throw Error('无效设备')
    if(busy.has(id)) throw Error('设备忙')
  }
  return {
    mode,
    async snapshot(){
      const results:Record<number,any>={}
      if(mode==='direct'){
        for(let i=0;i<drivers.length;i++){
          results[i]=await direct(i).catch(e=>({error:String(e)}))
        }
      }
      const data=mode!=='xfs'?{devices:match(''),unavailable:[]}:await inspect()
      const diagnostic=mode==='xfs'?await probe().catch(e=>String(e)):''
      return {diagnostic,mode,unavailable:data.unavailable,devices:data.devices.map((d,id)=>({
        ...d,id,driver:drivers[id],report:results[id],action:actions[id],fault:faults.has(id)
      }))}
    },
    async methods(id:number){
      if(mode!=='direct'||busy.size||!Number.isInteger(id)||id<0||id>=drivers.length)throw Error('不可执行驱动测试')
      busy.add(id)
      try{return await direct(id,true)}finally{busy.delete(id)}
    },
    async status(id:number,name:string,operation='status'){
      if(mode!=='xfs'||busy.size)throw Error('当前不可查询')
      busy.add(id)
      try{return await probe(id,name,operation)}finally{busy.delete(id)}
    },
    async fault(id:number,enabled:boolean){
      validate(id)
      if(typeof enabled!=='boolean') throw Error('无效状态')
      if(enabled) faults.add(id)
      else faults.delete(id)
    },
    async execute(id:number){
      validate(id)
      busy.add(id)
      try{
        await delay(450)
        if(faults.has(id)) throw Error('模拟设备离线，请先恢复设备')
        switch(id){
          case 0:return {name:'测试用户',documentNo:'MOCK-ID-001'}
          case 1:return {cardNo:'MOCK-IC-002'}
          case 2:return {code:'DEMO-2026-0003'}
          case 3:return {job:++pages,message:'模拟打印完成，未发送到打印机'}
          case 4:return {door:'关闭',indicator:'绿色'}
          default:throw Error('未知操作')
        }
      } finally { busy.delete(id) }
    }
  }
}
type Service=ReturnType<typeof createService>
export type Terminal=Omit<Service,'snapshot'|'mode'> & {printTest():Promise<string>;snapshot(mode?:string):ReturnType<Service['snapshot']>}
