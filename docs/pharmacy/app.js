import { installDemoFeedback } from '../messaging-demo/feedback.js';
import { sharedHealth } from '../messaging-demo/workflow.js';
import { installDemoOrderDialog } from './demo-order-dialog.js';
import { mountMessaging } from '../messaging.js';
import { demoRequest } from '../messaging-demo/demo-data.js';
import { getCompletedMedicineSales } from '../medicine-order.js';
import { renderSalesHistory } from './sales-history.js';

(() => {
  'use strict';
  const KEYS={accounts:'smartPharmacyOwnerAccounts_v1',session:'smartPharmacyOwnerSession_v1',profile:'smartPharmacyPharmacyProfile_v1',submissions:'sp_pharmacy_submissions_v1'};
  const $=s=>document.querySelector(s), read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d}catch{return d}}, write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
  const refreshManualOrderHistory = installDemoOrderDialog({
    getOwnerEmail: () => read(KEYS.session, null)?.email,
    getPharmacy: readOwnerProfile,
    onConfirmed: () => $('[data-view="history"]').click(),
  });
  installDemoFeedback($('#ownerDemoFeedbackButton'), $('#ownerDemoFeedbackDialog'), 'pharmacy', () => read(KEYS.session, null)?.email);
  function showDemoContact(thread) {
    const dialog = $('#ownerDemoHealthDialog');
    const target = $('#ownerDemoHealthContent');
    target.replaceChildren();
    try {
      const health = sharedHealth(thread.customerEmail, read(KEYS.session, null)?.email);
      if (!health) target.textContent = 'Khách hàng chưa chia sẻ thông tin sức khỏe với tài khoản nhà thuốc này.';
      else {
        for (const [label, value] of [['Tiền sử bệnh', health.history], ['Dị ứng', health.allergies]]) {
          const line = document.createElement('p');
          const title = document.createElement('strong');
          title.textContent = label;
          line.append(title, document.createTextNode(' · ' + (value || 'Chưa nhập')));
          target.append(line);
        }
      }
    } catch {
      target.textContent = 'Chưa đọc được thông tin đã chia sẻ.';
    }
    dialog.showModal();
  }
  const authGate=$('#authGate'),appShell=$('#appShell'),authForm=$('#ownerAuthForm');let authMode='login',map=null,marker=null,photo='',existingCatalog=[],selectedExisting=null;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function message(t,error=false){$('#authMessage').textContent=t;$('#authMessage').classList.toggle('error',error)}
  function switchAuth(mode){authMode=mode;const reg=mode==='register';$('#loginTab').classList.toggle('active',!reg);$('#registerTab').classList.toggle('active',reg);$('#ownerNameField').hidden=$('#ownerConfirmField').hidden=!reg;$('#ownerName').required=$('#ownerConfirmPassword').required=reg;$('#authHeading').textContent=reg?'Tạo tài khoản chủ hiệu thuốc':'Đăng nhập quản lý hiệu thuốc';$('#ownerAuthSubmit').textContent=reg?'Tạo tài khoản':'Đăng nhập';message('')}
  const defaults={name:'',address:'',phone:'',hours:'',description:'',lat:'',lng:'',photo:'',verification:'Chưa gửi duyệt'};
  function readOwnerProfile() {
    const email = read(KEYS.session, null)?.email;
    if (!email) return defaults;
    const lastProfile = read(KEYS.profile, defaults);
    if (lastProfile.ownerEmail === email) return lastProfile;
    return read(KEYS.submissions, []).findLast(profile => profile.ownerEmail === email) || defaults;
  }
  function distanceMeters(a,b){const r=6371000,rad=x=>x*Math.PI/180,dl=rad(b.lat-a.lat),dn=rad(b.lon-a.lon),v=Math.sin(dl/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dn/2)**2;return 2*r*Math.asin(Math.sqrt(v))}
  function pharmacyName(item){const t=item.tags||{};return t.name||t['name:vi']||t['name:en']||t.brand||'Nhà thuốc chưa có tên'}
  async function loadExistingCatalog(){const select=$('#existingPharmacyMatch');if(!select)return;try{const res=await fetch('../data/pharmacies/vietnam.json',{cache:'force-cache'});if(!res.ok)throw new Error('catalog');const data=await res.json();existingCatalog=(data.elements||[]).filter(x=>x.tags&&(x.tags.amenity==='pharmacy'||x.tags.healthcare==='pharmacy'||['pharmacy','drugstore'].includes(x.tags.shop)));refreshExistingMatches()}catch{select.innerHTML='<option value="">Không tải được danh mục bản đồ; có thể gửi hồ sơ mới</option>'}}
  function refreshExistingMatches(){const select=$('#existingPharmacyMatch');if(!select)return;const lat=Number($('#profileLat').value),lon=Number($('#profileLng').value);if(!Number.isFinite(lat)||!Number.isFinite(lon)){select.innerHTML='<option value="">Chọn vị trí trên bản đồ trước</option>';return}const nearby=existingCatalog.map(item=>({item,coords:{lat:Number(item.lat??item.center?.lat),lon:Number(item.lon??item.center?.lon)}})).filter(x=>Number.isFinite(x.coords.lat)&&Number.isFinite(x.coords.lon)).map(x=>({...x,distance:distanceMeters({lat,lon},x.coords)})).filter(x=>x.distance<=250).sort((a,b)=>a.distance-b.distance).slice(0,12);const current=selectedExisting;if(current&&!nearby.some(x=>`${x.item.type}-${x.item.id}`===current))selectedExisting=null;select.innerHTML='<option value="">Không có / không khớp – gửi hồ sơ nhà thuốc mới</option>'+nearby.map(x=>`<option value="${x.item.type}-${x.item.id}">${esc(pharmacyName(x.item))} · ${Math.round(x.distance)} m${x.item.tags?.['addr:street']?' · '+esc(x.item.tags['addr:street']):''}</option>`).join('');if(current&&nearby.some(x=>`${x.item.type}-${x.item.id}`===current))select.value=current;$('#existingPharmacyMatchNote').textContent=nearby.length?`Tìm thấy ${nearby.length} nhà thuốc hiện hữu trong bán kính 250 m. Chỉ chọn nếu đúng cùng một cơ sở.`:'Chưa thấy nhà thuốc hiện hữu trong bán kính 250 m. Nếu nhà thuốc chưa có trên bản đồ, hãy để trống và gửi hồ sơ mới.'}
  function fillProfile(){const p=readOwnerProfile();for(const k of ['name','address','phone','hours','description'])$('#profile'+k[0].toUpperCase()+k.slice(1)).value=p[k]||'';$('#profileLat').value=p.lat||'';$('#profileLng').value=p.lng||'';photo=p.photo||'';selectedExisting=p.linkedOsmId||null;const preview=$('#profilePhotoPreview');if(photo)preview.src=photo;else preview.removeAttribute('src');preview.style.display=photo?'block':'none';$('#profilePhoto').value='';if(map){map.remove();map=null;marker=null}$('#profileStatus').textContent=p.verification||'';loadExistingCatalog();setTimeout(initMap,120)}
  function initMap(){const el=$('#pharmacyLocationMap');if(!el||!window.L||map)return;const lat=Number($('#profileLat').value)||21.0285,lng=Number($('#profileLng').value)||105.8542;map=L.map(el).setView([lat,lng],15);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map);marker=L.marker([lat,lng],{draggable:true}).addTo(map);const set=(a,b)=>{$('#profileLat').value=a.toFixed(7);$('#profileLng').value=b.toFixed(7);$('#profileCoordinates').textContent=`Đã chọn: ${a.toFixed(6)}, ${b.toFixed(6)}`;refreshExistingMatches()};set(lat,lng);map.on('click',e=>{marker.setLatLng(e.latlng);set(e.latlng.lat,e.latlng.lng)});marker.on('dragend',()=>{const q=marker.getLatLng();set(q.lat,q.lng)});setTimeout(()=>map.invalidateSize(),150)}
  $('#existingPharmacyMatch')?.addEventListener('change',e=>{selectedExisting=e.target.value||null;const found=existingCatalog.find(x=>`${x.type}-${x.id}`===selectedExisting);if(found){const t=found.tags||{};if(!$('#profileName').value.trim())$('#profileName').value=pharmacyName(found);if(!$('#profileAddress').value.trim())$('#profileAddress').value=[t['addr:housenumber'],t['addr:street'],t['addr:suburb']||t['addr:district'],t['addr:city']].filter(Boolean).join(', ');if(!$('#profilePhone').value.trim())$('#profilePhone').value=t.phone||t['contact:phone']||'';const lat=Number(found.lat??found.center?.lat),lon=Number(found.lon??found.center?.lon);if(Number.isFinite(lat)&&Number.isFinite(lon)){marker?.setLatLng([lat,lon]);map?.setView([lat,lon],17);$('#profileLat').value=lat;$('#profileLng').value=lon;$('#profileCoordinates').textContent=`Đã chọn nhà thuốc trên bản đồ: ${lat.toFixed(6)}, ${lon.toFixed(6)}`}}});
  function showWorkspace(account){write(KEYS.session,{email:account.email,name:account.name});authGate.classList.add('hidden');appShell.classList.remove('hidden');$('#userAvatar').textContent=(account.name||account.email).split(/[\s@._-]+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('')||'NT';fillProfile();$('[data-view="profile"]').click()}
  $('#loginTab').addEventListener('click',()=>switchAuth('login'));$('#registerTab').addEventListener('click',()=>switchAuth('register'));
  authForm.addEventListener('submit',e=>{e.preventDefault();const email=$('#ownerEmail').value.trim().toLowerCase(),password=$('#ownerPassword').value,accounts=read(KEYS.accounts,[]);if(authMode==='register'){if(!$('#ownerName').value.trim())return message('Vui lòng nhập tên chủ hiệu thuốc.',true);if(password!==$('#ownerConfirmPassword').value)return message('Mật khẩu nhập lại chưa khớp.',true);if(accounts.some(a=>a.email===email))return message('Email này đã được đăng ký. Hãy đăng nhập.',true);accounts.push({name:$('#ownerName').value.trim(),email,password});if(!write(KEYS.accounts,accounts))return message('Không thể lưu tài khoản trên trình duyệt này.',true);switchAuth('login');$('#ownerEmail').value=email;$('#ownerPassword').value='';return message('Đăng ký thành công. Hãy đăng nhập.')}const account=accounts.find(a=>a.email===email&&a.password===password);if(!account)return message('Email hoặc mật khẩu chưa đúng. Nếu chưa có tài khoản, hãy chọn Đăng ký.',true);showWorkspace(account)});
  $('#logoutButton').addEventListener('click',()=>{localStorage.removeItem(KEYS.session);appShell.classList.add('hidden');authGate.classList.remove('hidden');authForm.reset();switchAuth('login')});
  $('#profilePhoto').addEventListener('change',e=>{const f=e.target.files?.[0];if(!f)return;if(!f.type.startsWith('image/')){e.target.value='';$('#profileStatus').textContent='Vui lòng chọn tệp ảnh.';return}if(f.size>2*1024*1024){e.target.value='';$('#profileStatus').textContent='Ảnh tối đa 2 MB.';return}const r=new FileReader();r.onload=()=>{photo=String(r.result);$('#profilePhotoPreview').src=photo;$('#profilePhotoPreview').style.display='block'};r.readAsDataURL(f)});
  $('#profileForm').addEventListener('submit',e=>{e.preventDefault();const previous=readOwnerProfile(),session=read(KEYS.session,{}),linked=selectedExisting||$('#existingPharmacyMatch')?.value||'',p={...previous,name:$('#profileName').value.trim(),address:$('#profileAddress').value.trim(),phone:$('#profilePhone').value.trim(),hours:$('#profileHours').value.trim(),description:$('#profileDescription').value.trim(),lat:$('#profileLat').value,lng:$('#profileLng').value,photo,ownerEmail:session.email||'',linkedOsmId:linked||null,status:linked?'linked-existing':'pending',verification:linked?'Đã liên kết nhà thuốc đã có trên bản đồ':'Chờ Admin duyệt bổ sung',submittedAt:Date.now()};if(!p.name||!p.address||!p.phone)return $('#profileStatus').textContent='Vui lòng nhập tên, địa chỉ và số điện thoại.';if(!p.lat||!p.lng)return $('#profileStatus').textContent='Hãy bấm chọn vị trí nhà thuốc trên bản đồ.';if(!linked&&!p.photo)return $('#profileStatus').textContent='Vui lòng tải ảnh mặt tiền hoặc bảng hiệu nhà thuốc cho hồ sơ nhà thuốc mới.';p.id=previous.id||`DEMO-${Date.now()}`;const list=read(KEYS.submissions,[]),i=list.findIndex(x=>x.id===p.id);if(i>=0)list[i]=p;else list.push(p);if(!write(KEYS.profile,p)||!write(KEYS.submissions,list))return $('#profileStatus').textContent='Không thể lưu hồ sơ. Bộ nhớ trình duyệt có thể đã đầy.';$('#profileStatus').textContent=linked?'Đã liên kết với nhà thuốc có sẵn trên bản đồ trong bản DEMO. Không cần gửi duyệt bổ sung; thông tin liên hệ được cập nhật trên trình duyệt này.':'Đã gửi hồ sơ nhà thuốc mới kèm vị trí và ảnh. Hồ sơ đang chờ Admin duyệt.'});
  function refreshSalesHistory() {
    refreshManualOrderHistory();
    renderSalesHistory($('#salesHistory'), getCompletedMedicineSales(readOwnerProfile()));
  }

  let demoInboxMounted = false;
  const viewTitles = {
    profile: 'Thông tin nhà thuốc',
    history: 'Lịch sử đơn hàng',
    inbox: 'Hộp thư nhà thuốc',
  };

  document.querySelectorAll('.nav-item[data-view]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('.nav-item[data-view]').forEach(item => {
      item.classList.toggle('active', item === button);
      if (item === button) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    const view = button.dataset.view;
    document.querySelectorAll('.view').forEach(section => section.classList.toggle('active', section.id === `view-${view}`));
    $('#pageTitle').textContent = viewTitles[view];
    if (view === 'profile') setTimeout(() => map?.invalidateSize(), 100);
    if (view === 'history') refreshSalesHistory();
    if (view === 'inbox' && !demoInboxMounted) {
      mountMessaging($('#ownerDemoInbox'), { role: 'pharmacy', request: demoRequest('pharmacy'), onContact: showDemoContact });
      demoInboxMounted = true;
    }
  }));
  window.addEventListener('storage',e=>{if(e.key===KEYS.submissions){const p=readOwnerProfile();if(p.id){const found=read(KEYS.submissions,[]).find(x=>x.id===p.id);if(found)$('#profileStatus').textContent=found.verification||'Chờ Admin duyệt'}}});
  switchAuth('login');const session=read(KEYS.session,null),account=session&&read(KEYS.accounts,[]).find(a=>a.email===session.email);if(account)showWorkspace(account);
})();
