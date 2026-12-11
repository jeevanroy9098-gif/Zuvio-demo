'use strict';
// Offline practice data. No accounts, server requests, or real payment details.
const DEMO_KEY = 'zuvio.practice.v1';
const FEE = 30;
const AREAS = ['Kothagudem','Palvancha'];
const ADDRESSES = ['Demo House 12, Sample Street','Demo Flat 4, Example Colony'];
const seedRestaurants = [
  [1,'Coal Town Biryani Kitchen','Kothagudem','biryani','25–35 min',4.5],
  [2,'Sunrise Tiffin House','Kothagudem',null,'20–30 min',4.4],
  [3,'Palvancha Spice Table','Palvancha','biryani','25–35 min',4.6],
  [4,'Green Plate Café','Palvancha',null,'20–30 min',4.3]
].map(([id,name,area,image,eta,rating])=>({id,name,area,image,eta,rating,active:true}));
const seedMenu = [
  [1,1,'Chicken Dum Biryani','Biryani',219,'Slow-cooked basmati rice with spiced chicken.'],
  [2,1,'Paneer Biryani','Biryani',189,'Fragrant rice layered with marinated paneer.'],
  [3,1,'Chicken 65','Starters',159,'Chilli, curry leaves and crisp chicken bites.'],
  [4,2,'Masala Dosa','Tiffins',89,'Crisp dosa with potato masala and chutney.'],
  [5,2,'Idli with Sambar','Tiffins',59,'Steamed idli, sambar and coconut chutney.'],
  [6,2,'Pesarattu','Tiffins',99,'Green gram dosa with ginger chutney.'],
  [7,3,'Palvancha Chicken Biryani','Biryani',229,'Andhra-style chicken and fragrant basmati.'],
  [8,3,'Gobi 65','Starters',129,'Crisp cauliflower with chilli and curry leaves.'],
  [9,4,'Paneer Roll','Rolls',139,'Spiced paneer and crunchy vegetables.'],
  [10,4,'Veg Fried Rice','Indo-Chinese',149,'Wok-tossed rice with garden vegetables.']
].map(([id,restaurant_id,name,category,price,description])=>{
  const {name:restaurant,area}=seedRestaurants.find(r=>r.id===restaurant_id);
  return {id,restaurant_id,name,category,price,description,restaurant,area,available:true};
});
const seed=()=>({restaurants:seedRestaurants,menu:seedMenu,coupons:[{code:'WELCOME20',discount:20,minimum:149,active:true}],orders:[]});
function loadDemo(){
  const saved=localStorage.getItem(DEMO_KEY);
  if(saved){try {return JSON.parse(saved);} catch {}}
  return JSON.parse(JSON.stringify(seed()));
}
function fail(message,status=400){const error=new Error(message);error.status=status;throw error;}
const now=()=>Math.floor(Date.now()/1000);
function quoteDemo(state,data){
  if(!AREAS.includes(data.area)||!data.items?.length) fail('Choose a delivery area and add a dish.');
  const items=data.items.map(({id,qty})=>{
    const food=state.menu.find(d=>d.id===id&&d.available&&d.area===data.area);
    if(!food||!state.restaurants.some(r=>r.id===food.restaurant_id&&r.active)||!Number.isInteger(qty)||qty<1||qty>20)fail('A dish is no longer available. Review your cart.',409);
    return {...food,qty};
  });
  if(new Set(items.map(i=>i.restaurant_id)).size!==1)fail('Use one restaurant per order.');
  const subtotal=items.reduce((sum,i)=>sum+i.price*i.qty,0);
  const code=String(data.coupon||'').trim().toUpperCase();
  const coupon=state.coupons.find(c=>c.code===code&&c.active);
  if(code&&!coupon)fail('That demo coupon is not active.');
  if(coupon&&subtotal<coupon.minimum)fail('Coupon requires a subtotal of '+money(coupon.minimum)+'.');
  const discount=coupon?Math.min(coupon.discount,subtotal):0;
  return {items,subtotal,discount,total:subtotal+FEE-discount};
}
async function api(path,input){
  const state=loadDemo(), d=input||{};
  const save=()=>localStorage.setItem(DEMO_KEY,JSON.stringify(state));
  const order=()=>state.orders.find(o=>o.id===d.id)||fail('Demo order not found.',404);
  const nextId=items=>Math.max(0,...items.map(i=>i.id))+1;
  const short=(value,max)=>String(value||'').trim().slice(0,max);
  switch(path){
    case 'catalog': {const restaurants=state.restaurants.filter(r=>r.active);return {restaurants,menu:state.menu.filter(i=>i.available&&restaurants.some(r=>r.id===i.restaurant_id)),fee:FEE};}
    case 'quote': return quoteDemo(state,d);
    case 'orders': {
      if(!input)return {orders:state.orders};
      const prior=state.orders.find(o=>o.request_key===d.request_key);
      if(prior)return prior;
      const q=quoteDemo(state,d);
      if(d.expected_total!==q.total)fail('Cart total changed. Please try again.',409);
      if(!ADDRESSES.includes(d.address)||!['cod','demo_upi'].includes(d.payment_method))fail('Choose a sample address and payment method.');
      const id='DEMO-'+d.request_key.split('-')[0].toUpperCase();
      const created=now();
      const o={...q,id,created,request_key:d.request_key,restaurant:q.items[0].restaurant,address:d.address,area:d.area,status:'New',history:[{status:'New',at:created}],payment:{status:d.payment_method==='cod'?'Simulated cash on delivery':'Simulated UPI · No charge',reference:id}};
      state.orders.unshift(o);state.orders=state.orders.slice(0,40);save();return o;
    }
    case 'orders/cancel':
    case 'admin/cancel': {
      const o=order(), index=stages.indexOf(o.status);
      if(!(path==='orders/cancel'?index===0:index>=0&&index<=3))fail('This demo order cannot be cancelled.');
      o.status='Cancelled';o.history.push({status:o.status,at:now(),reason:short(d.reason,150)});save();return o;
    }
    case 'admin/data':return state;
    case 'admin/status':{
      const o=order();
      const next=stages[stages.indexOf(o.status)+1];
      if(o.status!==d.expected||!next||!stages.includes(o.status))fail('Order status changed. Refresh and try again.',409);
      o.status=next;o.history.push({status:next,at:now()});save();return o;
    }
    case 'admin/toggle': {
      if(!['restaurants','menu'].includes(d.kind))fail('Unknown listing.');
      const entry=state[d.kind].find(i=>i.id===Number(d.id));
      if(!entry)fail('Listing not found.',404);
      const key=d.kind==='restaurants'?'active':'available';entry[key]=!entry[key];break;
    }
    case 'admin/coupon-toggle': {
      const coupon=state.coupons.find(c=>c.code===d.code);
      if(!coupon)fail('Coupon not found.',404);
      coupon.active=!coupon.active;break;
    }
    case 'admin/restaurant': {
      const name=short(d.name,100);
      if(!name||!AREAS.includes(d.area))fail('Choose a fictional name and area.');
      state.restaurants.push({id:nextId(state.restaurants),name,area:d.area,active:true});break;
    }
    case 'admin/menu': {
      const r=state.restaurants.find(i=>i.id===Number(d.restaurant_id));
      const name=short(d.name,120),category=short(d.category,60),description=short(d.description,300),price=Number(d.price);
      if(!r||!name||!category||!description||!Number.isInteger(price)||price<1||price>10000)fail('Complete the dish details.');
      state.menu.push({id:nextId(state.menu),restaurant_id:r.id,restaurant:r.name,area:r.area,name,category,description,price,available:true});break;
    }
    case 'admin/coupon': {
      const code=short(d.code,32).toUpperCase(), discount=Number(d.discount),minimum=Number(d.minimum);
      if(!/^[A-Z0-9_-]{3,32}$/.test(code)||!Number.isInteger(discount)||!Number.isInteger(minimum)||discount<1||minimum<discount||minimum>1000000||state.coupons.some(c=>c.code===code))fail('Enter a new code and valid coupon amounts.');
      state.coupons.push({code,discount,minimum,active:true});break;
    }
    default:fail('Unknown demo action.',404);
  }
  save();return {ok:true};
}
