import type {WebContents} from 'electron'

// This test never initiates a real read, scan or print.
export async function checkNavigation(web:WebContents){
  await web.executeJavaScript(`(async()=>{
    const el=selector=>document.querySelector(selector)
    const wait=async test=>{
      for(let i=0;i<400;i++){
        if(test())return
        await new Promise(resolve=>setTimeout(resolve,25))
      }
      throw Error('Navigation timeout '+document.body.innerText.slice(0,350))
    }
    const click=async selector=>{
      const button=el(selector)
      if(!button||button.disabled)throw Error('Button unavailable '+selector)
      button.click()
      await Promise.resolve()
      await wait(()=>!el('nav button').disabled)
    }
    const action=async(name,expectResponse=true)=>{
      await click('[data-action="'+name+'"]')
      await wait(()=>el('[data-response]'))
      const r=JSON.parse(el('[data-response]').textContent)
      if(r.action!==name||r.responded!==expectResponse)throw Error(JSON.stringify(r).slice(0,250))
      return r.data
    }
    if(!el('#business-home')||el('#device-test'))throw Error('Unexpected startup page')
    await click('nav button:last-child')
    await wait(()=>el('[data-device]')&&!el('nav button').disabled)
    await click('[data-mode=mock]')
    if((await action('read')).documentNo!=='MOCK-ID-001')throw Error('Mock result')
    await action('offline')
    await action('read',false)
    await action('restore')
    await click('[data-mode=xfs]')
    if(!el('select')||!el('[data-action=read]'))throw Error('Missing XFS actions')
    await click('[data-mode=direct]')
    for(let i=0;i<5;i++){
      await click('[data-device="'+i+'"]')
      const feature=['read','read','scan','printTest','status'][i]
      if(!el('[data-action="'+feature+'"]'))throw Error('Missing '+feature)
      for(const key of ['open','version','status','close']){
        const d=await action(key)
        if(d.calls.length!==1||d.opened!==(key!=='close'))throw Error(JSON.stringify(d))
      }
      const d=await action('status')
      if(d.opened||d.calls.length!==3)throw Error('Temporary session did not close')
    }
    await click('nav button:first-child')
    await wait(()=>el('#business-home')&&!el('#device-test'))
  })()`)
}
