export const devices=[
  {key:'idCard',label:'身份证阅读器',driver:'RFIDCDev',logical:'IDCARDREADER'},
  {key:'icCard',label:'IC 卡阅读器',driver:'RFIDCDev',logical:'ICCardReader'},
  {key:'scanner',label:'扫码器',driver:'BarcodeScannerDev',logical:'BCR'},
  {key:'printer',label:'A4 打印机',driver:'SysPrinterDev',logical:'A4Printer'},
  {key:'sensors',label:'传感器与指示灯',driver:'IOSignalCtrBoardDev',logical:'SIU'}
] as const
export const operations=['inspect','open','version','status','close'] as const
export type DeviceKey=typeof devices[number]['key']
export const idOperations=['inspect','open','iInit','version','status','iReadTrack','close'] as const
export type CommonOperation=typeof operations[number]
export type Operation=typeof idOperations[number]
export type NativeAction=Exclude<Operation,'inspect'>
export interface DriverCall{
  key:string
  rc:boolean|number|string
  outputWritten?:boolean
  errorWords?:number[]
  segmentBytes?:number[]
  rawHex?:string[]
  version?:string
}
export interface NativeResult{
  opened:boolean
  calls:DriverCall[]
  message?:string
}
export interface Inspection{
  name:string
  version:string
  file:string
  hash:string
  symbols:{total:number;entries:{key:string;kind:string;resolved:boolean}[]}
  names:string[]
  msxfs:boolean
}
export type ResultData<A extends Operation>=A extends 'inspect'?Inspection:NativeResult
export type Reply<A extends Operation=Operation>={
  mode:'direct';device:DeviceKey;action:A;elapsedMs:number
}&({responded:true;data:ResultData<A>}|{responded:false;error:string})
export type DeviceApi<A extends Operation=CommonOperation>={ [K in A]:()=>Promise<Reply<K>> }
export type GrgApi=Record<DeviceKey,DeviceApi>&{idCard:DeviceApi<Operation>;release:()=>Promise<void>}
