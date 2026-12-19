import {locations,registryRoots} from './paths'
import {app,BrowserWindow,ipcMain,dialog} from 'electron'
import {createSdk} from './sdk'
import {devices} from './devices'
import path from 'node:path'
const testPage=process.argv.includes('--direct')||process.argv.includes('--verify-grg')
app.whenReady().then(async()=>{
  const smoke=process.argv.includes('--smoke')
  const win=new BrowserWindow({show:!smoke,width:1140,height:820,minWidth:900,minHeight:680,autoHideMenuBar:true,
    webPreferences:{backgroundThrottling:!smoke,sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'preload.js')}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',event=>event.preventDefault())
  const config=locations(path.join(app.getPath('userData'),'grg-paths.json'),await registryRoots())
  const sdk=createSdk(config.get)
  ipcMain.handle('grg:paths',async(event,kind:unknown,action:unknown)=>{
    if(event.senderFrame!==win.webContents.mainFrame)throw Error('仅允许本地页面调用')
    if(kind===undefined)return config.get()
    if(kind!=='driver'&&kind!=='dunite')throw Error('未知目录')
    if(sdk.inUse())throw Error('请先释放所有实例')
    if(action==='reset')return config.save(kind)
    if(action!=='choose')throw Error('未知操作')
    const result=await dialog.showOpenDialog(win,{
      title:kind==='driver'?'选择 GRGDevDriver 目录':'选择 Dunite 的 bin 目录',
      defaultPath:config.get()[kind].dir,properties:['openDirectory']
    })
    if(result.canceled||!result.filePaths.length)return null
    if(sdk.inUse())throw Error('请先释放所有实例')
    return config.save(kind,result.filePaths[0])
  })
  win.on('closed',sdk.dispose)
  win.webContents.on('did-start-loading',sdk.dispose)
  win.webContents.on('render-process-gone',sdk.dispose)
  ipcMain.handle('grg:release',()=>sdk.dispose())
  ipcMain.handle('grg:call',async(event,id,action)=>{
    const start=Date.now()
    const meta={action,device:devices[id]?.key,mode:'direct'}
    try{
      if(event.senderFrame!==win.webContents.mainFrame)throw Error('仅允许本地页面调用')
      const data=await sdk.call(id,action)
      return {...meta,responded:true,data,elapsedMs:Date.now()-start}
    }catch(e){
      return {...meta,responded:false,error:e instanceof Error?e.message:String(e),elapsedMs:Date.now()-start}
    }
  })
  if(smoke){
    setTimeout(()=>app.exit(1),55000)
    ipcMain.once('ready',async()=>{
      if(process.argv.includes('--navigation')){
        try{
          const {checkNavigation}=await import('./smoke')
          await checkNavigation(win.webContents,process.argv.includes('--test-id'))
          app.exit(0)
        }catch(error){console.error(error);app.exit(3)}
        return
      }
      const selector=!testPage?'#business-home':process.argv.includes('--verify-grg')?'[data-device][data-loaded=true]':'[data-device]'
      const count=await win.webContents.executeJavaScript('document.querySelectorAll('+JSON.stringify(selector)+').length')
      app.exit(count===(testPage?5:1)?0:2)
    })
  }
  await win.loadFile(path.join(__dirname,'../dist/index.html'),{hash:testPage?'test':'home'})
})
app.on('window-all-closed',()=>app.quit())

