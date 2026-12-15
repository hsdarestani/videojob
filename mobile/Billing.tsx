import {Offices} from "./Offices";
import { AtsConnection } from "./AtsConnection";
import {DemoCommerce,DemoIdentity} from "./Demo";
import { Button, Field } from "./ui";
import React,{useEffect,useRef,useState} from "react";
import {Alert,Linking,Text,View} from "react-native";
import {Api,Company,invoiceLink} from "./core";
type Statement={available:boolean;subscription:string|null;until:string|null;invoices:{invoice:string;hosted:string}[]};
type Plan={tier:"basic"|"employer";basic?:number;contract?:number;credits?:number;purchase?:boolean};
type Offers={hours:number;jobs:{id:number;title:string}[];paid:{job__title:string;expires:string;paused:boolean}[]};
type Order={id:number;brief:string;quote:string;accepted:string|null;cancelled:string|null;delivered:string|null;video_id:string|null};
type ProductionAccess={available:boolean;fixture:boolean};
export function Billing({api,candidate,en,color,internalDemo}:{api:Api;candidate:boolean;en:boolean;color:string;internalDemo:boolean}){
 const t=(de:string,eng:string)=>en?eng:de;
 const [companies,setCompanies]=useState<Company[]>([]),[company,select]=useState(0);
 const [statement,setStatement]=useState<Statement>(),[plan,setPlan]=useState<Plan>(),[offers,setOffers]=useState<Offers>(),[orders,setOrders]=useState<Order[]>();
 const [productionAccess,setProductionAccess]=useState<ProductionAccess>();
 const [code,setCode]=useState(""),[brief,setBrief]=useState(""),[pending,setPending]=useState(false),[busy,wait]=useState(false),[notice,tell]=useState("");
 const lock=useRef(false);
 const path=(endpoint:string,id=company)=>endpoint+(candidate?"":"?company="+id);
 const txt=(s:string,bold=false)=><Text style={{color,fontSize:bold?19:15,fontWeight:bold?"700":"400"}}>{s}</Text>;
 const btn=(label:string,action:()=>void,disabled=false)=><Button label={label} action={action} disabled={busy||disabled}/>;
 const field=(label:string,value:string,setter:(v:string)=>void,maxLength:number,multiline=false,editable=true)=><Field label={label} value={value} onChangeText={setter} maxLength={maxLength} multiline={multiline} editable={!busy&&editable}/>;
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;wait(true);tell("");try{await fn();}catch{tell(t("Vorgang nicht verfügbar. Bitte aktualisieren.","Action unavailable. Please refresh."));}finally{lock.current=false;wait(false);}}
 const confirm=(label:string,detail:string,fn:()=>Promise<void>)=>Alert.alert(label,detail,[{text:t("Abbrechen","Cancel"),style:"cancel"},{text:t("Bestätigen","Confirm"),onPress:()=>void run(fn)}]);
 async function load(id=company){
  setStatement(undefined);setPlan(undefined);setOffers(undefined);setOrders(undefined);setProductionAccess(undefined);
  if(!candidate&&!id)return;
  const [s,p,o,access]=await Promise.all([
   api<Statement|undefined>(path("billing/",id)), api<Plan|undefined>(path("plan/",id)),
   candidate?Promise.resolve(undefined):api<Offers|undefined>(path("boosts/",id)),
   candidate?Promise.resolve(undefined):api<ProductionAccess>("production/"+id+"/?availability=1").catch(()=>undefined),
  ]);
  setStatement(s);setPlan(p);setOffers(o);setProductionAccess(access);if(!s?.subscription)setPending(false);
 }
 useEffect(()=>{void run(async()=>{if(candidate)await load();else{const rows=(await api<Company[]>("companies/")).filter(c=>c.approved&&c.owner);setCompanies(rows);if(rows[0]){select(rows[0].id);await load(rows[0].id);}}});},[]);
 async function production(data?:object){setOrders((await api<{orders:Order[]}>("production/"+company+"/",data)).orders);}
 return <View style={{gap:12}}>
 {txt(t("Abos und Rechnungen","Plans and invoices"),true)}
 {txt(candidate?t("Basiszugang kostenlos. Keine Zahlungsdaten erforderlich.","Basic access is free. No payment details required."):t("Abrechnungsübersicht","Billing overview"))}
 {companies.map(c=><View key={c.id}>{btn((company===c.id?"✓ ":"")+c.name,()=>run(async()=>{select(c.id);setCode("");setBrief("");setPending(false);await load(c.id);}))}</View>)}
 {btn(t("Aktualisieren","Refresh"),()=>run(()=>load()),!candidate&&!company)}
 {internalDemo&&(candidate||company>0)?<DemoCommerce key={company} api={api} en={en} color={color} company={candidate?undefined:company}/>:null}
 {internalDemo&&<DemoIdentity api={api} en={en} color={color}/>}
 {!candidate&&<Offices key={"offices:"+company} api={api} en={en} color={color} company={companies.find(c=>c.id===company)}/>}
 {!candidate&&company>0&&<AtsConnection key={"ats:"+company} api={api} en={en} run={run} company={company}/>}
 {statement&&<>
 {txt(t("Abonnement","Subscription"),true)}
 {txt(statement.until?t("Bezahlt bis ","Paid through ")+new Date(statement.until).toLocaleString():t("Kein aktives Abo","No active subscription"))}
 {statement.subscription&&btn(pending?t("Kündigung angefragt","Cancellation requested"):t("Abo kündigen","Cancel subscription"),()=>confirm(t("Kündigung bestätigen","Confirm cancellation"),t("Zugang ändert sich erst nach bestätigtem Ereignis.","Access changes only after a verified event."),async()=>{await api(path("billing/"),{action:"cancel",subscription:statement.subscription,consent:true});setPending(true);}),pending)}
 {txt(t("Rechnungen","Invoices"),true)}
 {!statement.invoices.length&&txt(t("Keine Rechnungen","No invoices"))}
 {statement.invoices.map(i=><View key={i.invoice}>{invoiceLink(i.hosted)?btn(i.invoice,()=>run(async()=>{await Linking.openURL(invoiceLink(i.hosted)!); })):txt(i.invoice)}</View>)}
 </>}
 {plan?.tier==="employer"&&<>
 {txt(t("Anzeigenkontingent","Posting allowance"),true)}
 {txt(t("Kostenlos","Free")+" "+(plan.basic??0)+" · "+t("Vertrag","Contract")+" "+(plan.contract??0)+" · "+t("Guthaben","Credits")+" "+(plan.credits??0))}
 {__DEV__&&internalDemo&&<>{field(t("Testgutschein","Test voucher"),code,setCode,64)}{btn(t("Einlösen","Redeem"),()=>confirm(t("Gutschein einlösen","Redeem voucher"),t("Ein Guthaben für dieses Unternehmen.","One credit for this company."),async()=>{setPlan(await api<Plan>(path("plan/"),{code:code.trim()}));setCode("");}),!code.trim())}</>}
 </>}
 {offers&&<>
 {txt(t("Gesponserte Videos","Sponsored videos"),true)}
 {offers.paid.map((o,i)=><View key={i}>{txt(o.job__title+" · "+(o.paused?t("Pausiert","Paused"):t("Bezahlt bis","Paid through"))+" · "+new Date(o.expires).toLocaleString())}</View>)}
 {!offers.paid.length&&txt(t("Keine aktiven Boosts","No active boosts"))}
 </>}
 {!candidate&&company>0&&productionAccess?.available&&(!productionAccess.fixture||internalDemo)&&<>
 {txt(t("Videoproduktion","Video production"),true)}
 {btn(t("Aufträge abrufen","Load orders"),()=>run(()=>production()))}
 {orders&&!orders.some(o=>!o.cancelled&&!o.delivered)&&<>{field(t("Projektbeschreibung","Production brief"),brief,setBrief,1000,true)}{btn(productionAccess.fixture?t("Testangebot anfordern","Request test quote"):t("Angebot anfordern","Request quote"),()=>run(async()=>{await production({action:"create",brief:brief.trim()});setBrief("");}),!brief.trim())}</>}
 {orders?.map(o=><View key={o.id} style={{gap:6}}>{txt("#"+o.id+" · "+o.brief,true)}{!!o.quote&&txt(o.quote)}
 {o.cancelled?txt(t("Storniert","Cancelled")):o.delivered?txt(t("Geliefert · in Jobvideos prüfen","Delivered · review in job videos")):o.accepted?txt(t("Angenommen","Accepted")):<>
 {!!o.quote&&btn(productionAccess.fixture?t("Testangebot annehmen","Accept test quote"):t("Angebot annehmen","Accept quote"),()=>confirm(t("Angebot bestätigen","Confirm quote"),o.quote,()=>production({action:"accept",id:o.id,quote:o.quote,consent:true})))}
 {btn(t("Anfrage stornieren","Cancel request"),()=>confirm(t("Stornieren","Cancel"),o.brief,()=>production({action:"cancel",id:o.id})))}
 </>}</View>)}
 </>}
 {!!notice&&<Text accessibilityRole="alert" style={{color}}>{notice}</Text>}
 </View>;
}
