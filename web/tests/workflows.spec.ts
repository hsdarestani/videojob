import {execFileSync} from "node:child_process";
import {test, expect, type APIRequestContext} from "@playwright/test";

  async function post(client:APIRequestContext, route:string, data:object, method="POST"){
    const {csrf}=await (await client.get("/api/csrf/")).json();
    const res=await client.fetch("/api/"+route,{method,data,headers:{"X-CSRFToken":csrf}});
    expect(res.ok(),route+" "+res.status()).toBeTruthy();
    return res;
  }

test("right swipe, private invitation, matched chat and synchronized unread counts", async ({page, browser}) => {
  test.setTimeout(110000);
  const employer = await browser.newPage({viewport:{width:1280,height:840}});
  const name="Illustrator "+Date.now();
  await post(page.request,"auth/register/",{role:"candidate",email:"matching"+Date.now()+"@example.invalid",password:"Fixture-Only-127!",age:"adult",consent:true});
  await post(page.request,"me/",{profession:name,city:"Berlin",availability:"open",visibility:"visible",preferences:{instant:true}},"PATCH");
  await post(employer.request,"auth/login/",{email:"studio@example.invalid",password:process.env.VJ_DEMO_PASSWORD});
  const jobs=await (await page.request.get("/api/jobs/")).json();
  const job=jobs.find((j:{title:string})=>j.title==="Motion Designer");
  const path="jobs/"+job.id+"/candidates/";
  const talent=await (await employer.request.get("/api/"+path)).json();
  const {alias}=talent.find((p:{profession:string})=>p.profession===name);
  await post(employer.request,path,{alias});
  await page.goto("/#job="+job.id);
  await page.getByRole("button",{name:"Schließen",exact:true}).click();
  const feed=page.getByRole("article",{name:"Stellenfeed"});
  const rect=(await feed.boundingBox())!;
  const x=rect.x+rect.width*.26,y=rect.y+rect.height*.42;
  let submissions=0;
  page.on("request",r=>{if(r.url().includes("/apply/")&&r.method()==="POST")submissions++});
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+150,y,{steps:6});
  await page.mouse.up();
  const thread=page.getByRole("dialog");
  await expect(thread.getByText("Es ist ein Match!")).toBeVisible({timeout:15000});
  expect(submissions).toBe(1);
  const apps=async(client:APIRequestContext)=>(await client.get("/api/applications/")).json();
  const entries=await apps(page.request);
  expect(entries).toHaveLength(1);
  const {id}=entries[0];
  const unread=async(client:APIRequestContext)=>(await apps(client)).find((a:{id:number})=>a.id===id).unread;
  const input=thread.getByLabel("Nachricht",{exact:true});
  await input.focus();
  await page.setViewportSize({width:320,height:395});
  await page.keyboard.type("Hallo!");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Passt morgen?");
  await expect(input).toHaveValue("Hallo!\nPasst morgen?");
  await expect(input).toBeInViewport({ratio:0.98});
  await thread.getByRole("button",{name:"Senden",exact:true}).click();
  await expect.poll(()=>unread(employer.request)).toBe(1);
  await employer.goto("/#chat="+id);
  await expect(employer.getByText(/Passt morgen/)).toBeVisible();
  await expect.poll(()=>unread(employer.request)).toBe(0);
  await employer.getByLabel("Nachricht",{exact:true}).fill("Ja, gerne!");
  await employer.getByRole("button",{name:"Senden",exact:true}).click();
  await expect(thread.getByText("Ja, gerne!")).toBeVisible({timeout:18000});
  await expect.poll(()=>unread(page.request),{timeout:15000}).toBe(0);
  await employer.close();
});

test("candidate can compare published salaries and accept an anonymous invitation without disclosure", async ({page,request})=>{
  const name="Editor "+Date.now();
  await post(page.request,"auth/register/",{role:"candidate",email:"office"+Date.now()+"@example.invalid",password:"Fixture-Only-127!",age:"adult",consent:true});
  await post(page.request,"me/",{profession:name,city:"Berlin",availability:"open",visibility:"visible"},"PATCH");
  await post(request,"auth/login/",{email:"studio@example.invalid",password:process.env.VJ_DEMO_PASSWORD});
  const companies=await (await request.get("/api/companies/")).json();
  const job={title:name,city:"Berlin",country:"DE",employment:"full",description:"Gestalte unsere nächste Ausstellung.",currency:"EUR",period:"year"};
  const first=await (await post(request,"jobs/",{...job,company:companies[0].id,salary:50000})).json();
  await post(request,"jobs/",{...job,company:companies[1].id,salary:52000});
  await page.goto("/#job="+first.id);
  await page.getByText("Gehälter vergleichen",{exact:true}).click();
  const pay=page.locator(".payOffer");
  await expect(pay).toHaveCount(2);
  await expect(pay.first()).toContainText("52.000");
  if(process.env.VJ_CAPTURE){
    await pay.last().scrollIntoViewIfNeeded();
    await page.screenshot({path:process.env.VJ_CAPTURE+"/pay.png"});
  }
  const route="jobs/"+first.id+"/candidates/";
  const talent=await (await request.get("/api/"+route)).json();
  const {alias}=talent.find((p:{profession:string})=>p.profession===name);
  await post(request,route,{alias});
  await page.getByRole("button",{name:"Bewerbungen",exact:true}).click();
  await page.getByRole("button",{name:"Match annehmen"}).click();
  const dialog=page.getByRole("dialog");
  await expect(dialog.getByText("Es ist ein Match!")).toBeVisible();
  const id=(await (await page.request.get("/api/applications/")).json())[0].id;
  const snapshot=async()=>(await (await request.get("/api/applications/?application="+id)).json())[0].profile;
  expect(await snapshot()).toEqual({});
  page.once("dialog",d=>d.accept());
  await dialog.getByRole("button",{name:"Profil freigeben und chatten"}).click();
  await expect(dialog.getByLabel("Nachricht",{exact:true})).toBeVisible();
  expect((await snapshot()).profession).toBe(name);
});

test("oversized introduction is caught before upload",async ({page},info)=>{
  const movie=info.outputPath("intro.webm");
  execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","color=c=black:s=64x96:r=1","-t","91","-threads","1","-c:v","libvpx",movie]);
  await post(page.request,"auth/register/",{role:"candidate",email:"video"+Date.now()+"@example.invalid",password:"Fixture-Only-127!",age:"adult",consent:true});
  await page.goto("/");
  await page.getByText("Profil",{exact:true}).click();
  let uploads=0;
  page.on("request",r=>{if(r.url().includes("/api/assets/")&&r.method()==="POST")uploads++});
  await page.getByLabel(/Vorstellungsvideo · bis 90/).setInputFiles(movie);
  await expect(page.getByText(/Kürze dein Video/)).toBeVisible({timeout:8000});
  expect(uploads).toBe(0);
});
