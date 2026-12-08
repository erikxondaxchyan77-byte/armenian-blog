import { createClient } from '@supabase/supabase-js';
import './style.css';

const env = import.meta.env;
const supabaseUrl = env.VITE_SUPABASE_URL;
const supabaseKey = env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const $ = (s, root = document) => root.querySelector(s);
const app = $('#main-content');
let currentUser = null;
let isAdmin = false;
let currentPost = null;
let postsCache = [];

const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateText = value => new Intl.DateTimeFormat('hy-AM', {year:'numeric', month:'long', day:'numeric'}).format(new Date(value));
const toast = message => { const node = $('#toast'); node.textContent = message; node.classList.add('show'); setTimeout(() => node.classList.remove('show'), 3200); };
const contentMessage = (title, text, action = '') => `<section class="empty-state"><div class="empty-icon">✦</div><h2>${title}</h2><p>${text}</p>${action}</section>`;
const requireConfig = () => { if (!supabase) { app.innerHTML = contentMessage('Կայքը դեռ կարգավորված չէ', 'Միացրու Supabase-ը՝ .env ֆայլում լրացնելով նախագծի URL-ը և հանրային բանալին։ Տեղադրման քայլերը ներկայացված են README-ում։'); return false; } return true; };

async function refreshUser() {
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  currentUser = data.user || null;
  isAdmin = false;
  if (currentUser) {
    const { data: role } = await supabase.from('user_roles').select('role').eq('user_id', currentUser.id).eq('role', 'admin').maybeSingle();
    isAdmin = !!role;
  }
  $('#auth-button').textContent = currentUser ? 'Իմ հաշիվը' : 'Մուտք';
  $('#admin-nav').hidden = !isAdmin;
}

function renderHome() {
  app.innerHTML = `<section class="hero"><div class="hero-copy"><span class="eyebrow">ԱՆՁՆԱԿԱՆ ԲԼՈԳ</span><h1>Գաղափարներ, որոնք<br><span>արժե կիսվել։</span></h1><p>Տեղ, որտեղ հավաքվում են մտքերը, դիտարկումներն ու պատմությունները։</p></div><div class="hero-art" aria-hidden="true"><div class="art-circle circle-one"></div><div class="art-circle circle-two"></div><div class="art-note">Գրելը<br>մտածելն է։</div></div></section>
  <section class="posts-section"><div class="section-heading"><div><span class="eyebrow">ՎԵՐՋԻՆ ՀՐԱՊԱՐԱԿՈՒՄՆԵՐ</span><h2>Հոդվածներ</h2></div><label class="search-box"><span>⌕</span><input id="search-input" type="search" placeholder="Փնտրել հոդված..." aria-label="Փնտրել հոդված"></label></div><div id="posts-grid" class="posts-grid"><div class="loading">Բեռնվում են հոդվածները...</div></div></section>
  <section class="subscribe-banner"><div><span class="eyebrow">ՄԻ՛ ԲԱՑ ԹՈՂ ՆՈՐԸ</span><h2>Ստացի՛ր նոր հոդվածների<br>մասին ծանուցումներ։</h2><p>Միացրու ծանուցումները, որպեսզի նոր հրապարակումները բաց չթողնես։</p></div><button class="btn btn-light" id="subscribe-button">Միացնել ծանուցումները <span>→</span></button></section>`;
  loadPosts();
  $('#search-input').addEventListener('input', e => drawPosts(postsCache.filter(p => `${p.title} ${p.excerpt || ''} ${p.content}`.toLowerCase().includes(e.target.value.toLowerCase()))));
  $('#subscribe-button').addEventListener('click', toggleSubscription);
}

async function loadPosts() {
  const { data, error } = await supabase.from('posts').select('id,title,excerpt,cover_image,created_at,content').eq('published', true).order('created_at', {ascending:false});
  if (error) { $('#posts-grid').innerHTML = contentMessage('Չհաջողվեց բեռնել հոդվածները', escapeHTML(error.message)); return; }
  postsCache = data || []; drawPosts(postsCache);
}
function drawPosts(posts) {
  const grid = $('#posts-grid'); if (!grid) return;
  if (!posts.length) { grid.innerHTML = contentMessage('Դեռ հոդվածներ չկան', 'Նոր հրապարակումները կհայտնվեն այստեղ։'); return; }
  grid.innerHTML = posts.map((p, i) => `<article class="post-card"><a class="post-image" href="#/post/${p.id}">${p.cover_image ? `<img src="${escapeHTML(p.cover_image)}" alt="${escapeHTML(p.title)}" loading="lazy" onerror="this.style.display='none'">` : `<div class="image-placeholder">${String(i+1).padStart(2,'0')}</div>`}<span class="image-arrow">↗</span></a><div class="post-card-body"><div class="post-meta">${dateText(p.created_at)} <span>•</span> Հոդված</div><h3><a href="#/post/${p.id}">${escapeHTML(p.title)}</a></h3><p>${escapeHTML(p.excerpt || (p.content || '').slice(0,150))}</p><a class="read-link" href="#/post/${p.id}">Կարդալ ավելին <span>→</span></a></div></article>`).join('');
}

async function renderPost(id) {
  app.innerHTML = '<div class="loading">Բացվում է հոդվածը...</div>';
  const { data: post, error } = await supabase.from('posts').select('*').eq('id', id).single();
  if (error || (!post.published && !isAdmin)) { app.innerHTML = contentMessage('Հոդվածը չի գտնվել', 'Հնարավոր է՝ այն ջնջվել է կամ այլևս հասանելի չէ։', '<a class="btn btn-primary" href="#/">Վերադառնալ գլխավոր էջ</a>'); return; }
  currentPost = post;
  const [{ data: comments }, { data: likes }, { data: myLike }] = await Promise.all([
    supabase.from('comments').select('*').eq('post_id', id).eq('approved', true).order('created_at', {ascending:true}),
    supabase.from('likes').select('id').eq('post_id', id),
    currentUser ? supabase.from('likes').select('id').eq('post_id', id).eq('user_id', currentUser.id).maybeSingle() : Promise.resolve({data:null})
  ]);
  app.innerHTML = `<article class="article-page"><a class="back-link" href="#/">← Բոլոր հոդվածները</a><header class="article-header"><div class="post-meta">${dateText(post.created_at)} <span>•</span> Հոդված</div><h1>${escapeHTML(post.title)}</h1>${post.excerpt ? `<p class="article-lead">${escapeHTML(post.excerpt)}</p>` : ''}</header>${post.cover_image ? `<img class="article-cover" src="${escapeHTML(post.cover_image)}" alt="${escapeHTML(post.title)}">` : ''}<div class="article-content">${escapeHTML(post.content).split(/\n{2,}/).map(par => `<p>${par.replace(/\n/g,'<br>')}</p>`).join('')}</div><div class="article-actions"><button class="like-button ${myLike ? 'liked' : ''}" id="like-button" ${!currentUser ? 'title="Հավանելու համար մուտք գործիր"' : ''}>♡ <span>${likes?.length ?? 0}</span> Հավանել</button><span class="muted">${comments?.length || 0} մեկնաբանություն</span></div><section class="comments-section"><h2>Մեկնաբանություններ</h2><div id="comments-list">${(comments || []).length ? comments.map(c => `<div class="comment"><div class="comment-avatar">${escapeHTML((c.author_name || 'Օ').slice(0,1).toUpperCase())}</div><div><strong>${escapeHTML(c.author_name || 'Ընթերցող')}</strong><span class="comment-date">${dateText(c.created_at)}</span><p>${escapeHTML(c.body)}</p></div></div>`).join('') : '<p class="muted">Դեռ մեկնաբանություններ չկան։</p>'}</div>${currentUser ? `<form id="comment-form" class="comment-form"><textarea name="body" rows="3" maxlength="1500" placeholder="Գրի՛ր քո մեկնաբանությունը..." required></textarea><button class="btn btn-primary">Ուղարկել մեկնաբանությունը</button><small>Մեկնաբանությունը կհայտնվի հաստատումից հետո։</small></form>` : `<div class="login-prompt">Մեկնաբանելու համար անհրաժեշտ է <button class="text-button" id="comment-login">մուտք գործել</button>։</div>`}</section></article>`;
  $('#like-button').addEventListener('click', toggleLike);
  $('#comment-login')?.addEventListener('click', showAuthModal);
  $('#comment-form')?.addEventListener('submit', submitComment);
}

async function toggleLike() {
  if (!currentUser) { showAuthModal(); return; }
  const { data: existing } = await supabase.from('likes').select('id').eq('post_id', currentPost.id).eq('user_id', currentUser.id).maybeSingle();
  const result = existing ? await supabase.from('likes').delete().eq('id', existing.id) : await supabase.from('likes').insert({post_id:currentPost.id, user_id:currentUser.id});
  if (result.error) toast('Չհաջողվեց պահպանել հավանումը։'); else renderPost(currentPost.id);
}
async function submitComment(e) {
  e.preventDefault(); const body = new FormData(e.target).get('body').trim(); if (!body) return;
  const author = currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Ընթերցող';
  const { error } = await supabase.from('comments').insert({post_id:currentPost.id, user_id:currentUser.id, author_name:author, body});
  if (error) toast('Չհաջողվեց ուղարկել մեկնաբանությունը։'); else { toast('Մեկնաբանությունն ուղարկվել է հաստատման։'); renderPost(currentPost.id); }
}

function renderAdmin() {
  if (!currentUser || !isAdmin) { app.innerHTML = contentMessage('Մուտքը սահմանափակված է', 'Այս բաժինը հասանելի է միայն ադմինիստրատորին։', '<button class="btn btn-primary" id="admin-login">Մուտք գործել</button>'); $('#admin-login')?.addEventListener('click', showAuthModal); return; }
  app.innerHTML = `<section class="admin-page"><div class="admin-heading"><div><span class="eyebrow">ԿԱՌԱՎԱՐՄԱՆ ՎԱՀԱՆԱԿ</span><h1>Հոդվածների կառավարում</h1><p>Ստեղծիր, խմբագրիր և կառավարիր հրապարակումներդ։</p></div><button class="btn btn-primary" id="new-post">＋ Նոր հոդված</button></div><div class="admin-tabs"><button class="tab active" data-tab="posts">Հոդվածներ</button><button class="tab" data-tab="comments">Մեկնաբանություններ</button></div><div id="admin-content"></div></section>`;
  $('#new-post').addEventListener('click', () => showPostEditor());
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active')); b.classList.add('active'); b.dataset.tab === 'posts' ? loadAdminPosts() : loadAdminComments(); }));
  loadAdminPosts();
}
async function loadAdminPosts() {
  const {data, error} = await supabase.from('posts').select('*').order('created_at',{ascending:false}); const target=$('#admin-content'); if(!target)return;
  if(error){target.textContent='Չհաջողվեց բեռնել հոդվածները։';return;}
  target.innerHTML = data.length ? `<div class="admin-list">${data.map(p=>`<div class="admin-row"><div><strong>${escapeHTML(p.title)}</strong><span>${dateText(p.created_at)} · ${p.published?'Հրապարակված':'Սևագիր'}</span></div><div class="row-actions"><button class="btn btn-small btn-ghost" data-edit="${p.id}">Խմբագրել</button><button class="btn btn-small btn-danger" data-delete="${p.id}">Ջնջել</button></div></div>`).join('')}</div>` : contentMessage('Դեռ հոդվածներ չկան','Ստեղծիր առաջին հոդվածդ։');
  target.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>showPostEditor(data.find(p=>p.id===b.dataset.edit))));
  target.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',()=>deletePost(b.dataset.delete)));
}
async function loadAdminComments() {
  const target=$('#admin-content'); target.innerHTML='<div class="loading">Բեռնվում են մեկնաբանությունները...</div>';
  const {data,error}=await supabase.from('comments').select('*,posts(title)').order('created_at',{ascending:false}); if(error){target.textContent='Չհաջողվեց բեռնել մեկնաբանությունները։';return;}
  target.innerHTML=data.length?`<div class="admin-list">${data.map(c=>`<div class="admin-comment"><div><strong>${escapeHTML(c.author_name)} · ${escapeHTML(c.posts?.title||'Հոդված')}</strong><p>${escapeHTML(c.body)}</p><span>${dateText(c.created_at)} · ${c.approved?'Հաստատված':'Սպասում է հաստատման'}</span></div><div class="row-actions">${!c.approved?`<button class="btn btn-small btn-primary" data-approve="${c.id}">Հաստատել</button>`:''}<button class="btn btn-small btn-danger" data-comment-delete="${c.id}">Ջնջել</button></div></div>`).join('')}</div>`:contentMessage('Մեկնաբանություններ չկան','Երբ ընթերցողները մեկնաբանեն, դրանք կհայտնվեն այստեղ։');
  target.querySelectorAll('[data-approve]').forEach(b=>b.addEventListener('click',async()=>{const {error}=await supabase.from('comments').update({approved:true}).eq('id',b.dataset.approve);if(error)toast('Չհաջողվեց հաստատել։');else loadAdminComments();}));
  target.querySelectorAll('[data-comment-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('Ջնջե՞լ մեկնաբանությունը։'))return;const {error}=await supabase.from('comments').delete().eq('id',b.dataset.commentDelete);if(error)toast('Չհաջողվեց ջնջել։');else loadAdminComments();}));
}
function showPostEditor(post=null) {
  $('#modal-root').innerHTML=`<div class="modal-backdrop"><section class="modal modal-wide"><button class="modal-close" aria-label="Փակել">×</button><span class="eyebrow">ՀՐԱՊԱՐԱԿՈՒՄ</span><h2>${post?'Խմբագրել հոդվածը':'Նոր հոդված'}</h2><form id="post-form" class="stack-form"><label>Վերնագիր<input name="title" maxlength="160" required value="${escapeHTML(post?.title||'')}"></label><label>Կարճ նկարագրություն<textarea name="excerpt" rows="2" maxlength="300">${escapeHTML(post?.excerpt||'')}</textarea></label><label>Հոդվածի ամբողջական տեքստ<textarea name="content" rows="12" required>${escapeHTML(post?.content||'')}</textarea></label><label>Նկարի հղում (ըստ ցանկության)<input name="cover_image" type="url" placeholder="https://..." value="${escapeHTML(post?.cover_image||'')}"></label><label class="check-label"><input type="checkbox" name="published" ${post?.published!==false?'checked':''}> Հրապարակել հոդվածը</label><div class="form-actions"><button type="button" class="btn btn-ghost cancel-modal">Չեղարկել</button><button class="btn btn-primary">${post?'Պահպանել փոփոխությունները':'Ստեղծել հոդվածը'}</button></div></form></section></div>`;
  $('.modal-close').addEventListener('click',closeModal); $('.cancel-modal').addEventListener('click',closeModal); $('.modal-backdrop').addEventListener('click',e=>{if(e.target.classList.contains('modal-backdrop'))closeModal();});
  $('#post-form').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);const payload={title:f.get('title').trim(),excerpt:f.get('excerpt').trim(),content:f.get('content').trim(),cover_image:f.get('cover_image').trim()||null,published:f.get('published')==='on',author_id:currentUser.id};const result=post?await supabase.from('posts').update(payload).eq('id',post.id).select().single():await supabase.from('posts').insert(payload).select().single();if(result.error){toast('Սխալ՝ '+result.error.message);return;}closeModal();toast(post?'Փոփոխությունները պահպանվեցին։':'Հոդվածը ստեղծվեց։');loadAdminPosts();if(!post&&payload.published)sendNewPostNotification(result.data);});
}
async function deletePost(id){if(!confirm('Վստա՞հ ես, որ ցանկանում ես ջնջել այս հոդվածը։'))return;const {error}=await supabase.from('posts').delete().eq('id',id);if(error)toast('Չհաջողվեց ջնջել հոդվածը։');else{toast('Հոդվածը ջնջվեց։');loadAdminPosts();}}
function closeModal(){ $('#modal-root').innerHTML=''; }

function showAuthModal() {
  $('#modal-root').innerHTML=`<div class="modal-backdrop"><section class="modal"><button class="modal-close" aria-label="Փակել">×</button><span class="eyebrow">ԸՆԹԵՐՑՈՂԻ ՀԱՇԻՎ</span><h2 id="auth-title">Մուտք գործել</h2><p class="muted" id="auth-desc">Մուտք գործիր՝ հոդվածները հավանելու և մեկնաբանելու համար։</p><form id="auth-form" class="stack-form"><label id="name-field" hidden>Անուն<input name="name" maxlength="60"></label><label>Էլեկտրոնային փոստ<input name="email" type="email" autocomplete="email" required></label><label>Գաղտնաբառ<input name="password" type="password" minlength="8" autocomplete="current-password" required></label><button class="btn btn-primary" id="auth-submit">Մուտք գործել</button></form><p class="auth-switch"><span id="switch-text">Հաշիվ չունե՞ս։</span> <button class="text-button" id="switch-auth">Գրանցվել</button></p></section></div>`;
  let mode='login'; const switchMode=()=>{mode=mode==='login'?'signup':'login';$('#auth-title').textContent=mode==='login'?'Մուտք գործել':'Ստեղծել հաշիվ';$('#auth-submit').textContent=mode==='login'?'Մուտք գործել':'Գրանցվել';$('#name-field').hidden=mode==='login';$('#switch-text').textContent=mode==='login'?'Հաշիվ չունե՞ս։':'Արդեն ունե՞ս հաշիվ։';$('#switch-auth').textContent=mode==='login'?'Գրանցվել':'Մուտք գործել';$('#auth-desc').textContent=mode==='login'?'Մուտք գործիր՝ հոդվածները հավանելու և մեկնաբանելու համար։':'Գրանցվիր՝ մասնակցելու բլոգի քննարկումներին։';};
  $('.modal-close').addEventListener('click',closeModal); $('.modal-backdrop').addEventListener('click',e=>{if(e.target.classList.contains('modal-backdrop'))closeModal();}); $('#switch-auth').addEventListener('click',switchMode);
  $('#auth-form').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),email=f.get('email'),password=f.get('password');let result;if(mode==='login')result=await supabase.auth.signInWithPassword({email,password});else result=await supabase.auth.signUp({email,password,options:{data:{full_name:f.get('name').trim()}}});if(result.error){toast(result.error.message);return;}if(mode==='signup'&&!result.data.session){closeModal();toast('Գրանցումը կատարվեց։ Հաստատիր էլեկտրոնային փոստդ։');return;}closeModal();await refreshUser();toast(mode==='login'?'Մուտքը հաջողվեց։':'Հաշիվը ստեղծվեց։');route();});
}

async function toggleSubscription(){if(!currentUser){showAuthModal();toast('Ծանուցումները միացնելու համար նախ մուտք գործիր։');return;}const {data:existing}=await supabase.from('notification_subscribers').select('user_id').eq('user_id',currentUser.id).maybeSingle();if(existing){const {error}=await supabase.from('notification_subscribers').delete().eq('user_id',currentUser.id);toast(error?'Չհաջողվեց անջատել ծանուցումները։':'Ծանուցումներն անջատվեցին։');}else{const {error}=await supabase.from('notification_subscribers').insert({user_id:currentUser.id,email:currentUser.email});toast(error?'Չհաջողվեց միացնել ծանուցումները։':'Ծանուցումները միացված են։');}}
async function sendNewPostNotification(post){try{const {data}=await supabase.functions.invoke('notify-new-post',{body:{post_id:post.id}});if(data?.sent)toast(`Ծանուցումն ուղարկվեց ${data.sent} բաժանորդի։`);}catch(e){console.warn('Notification delivery was not configured:',e);}}

function renderAbout(){app.innerHTML=`<section class="about-page"><span class="eyebrow">ԻՄ ՄԱՍԻՆ</span><h1>Բարի գալուստ<br><span>իմ փոքրիկ անկյուն։</span></h1><p>Այս բլոգը ստեղծվել է մտքեր, գաղափարներ, հետաքրքիր բացահայտումներ և անձնական դիտարկումներ կիսելու համար։ Այստեղ կարող ես գտնել տարբեր թեմաներով հոդվածներ և մասնակցել քննարկումներին։</p><a class="btn btn-primary" href="#/">Կարդալ հոդվածները</a></section>`;}
function route(){if(!requireConfig())return;const path=location.hash.slice(1)||'/';if(path==='/')renderHome();else if(path==='/admin')renderAdmin();else if(path==='/about')renderAbout();else if(path.startsWith('/post/'))renderPost(path.split('/')[2]);else{app.innerHTML=contentMessage('Էջը չի գտնվել','Այս հասցեով էջ գոյություն չունի։','<a class="btn btn-primary" href="#/">Գլխավոր էջ</a>');}}
$('#auth-button').addEventListener('click',()=>{if(currentUser){$('#modal-root').innerHTML=`<div class="modal-backdrop"><section class="modal"><button class="modal-close">×</button><span class="eyebrow">ԻՄ ՀԱՇԻՎԸ</span><h2>${escapeHTML(currentUser.user_metadata?.full_name||currentUser.email)}</h2><p class="muted">${escapeHTML(currentUser.email)}</p>${isAdmin?'<a class="btn btn-primary full-btn" href="#/admin">Կառավարման վահանակ</a>':''}<button class="btn btn-danger full-btn" id="logout-button">Դուրս գալ</button></section></div>`;$('.modal-close').addEventListener('click',closeModal);$('.modal-backdrop').addEventListener('click',e=>{if(e.target.classList.contains('modal-backdrop'))closeModal();});$('#logout-button').addEventListener('click',async()=>{await supabase.auth.signOut();closeModal();await refreshUser();route();toast('Դուրս եկար հաշվից։');});}else showAuthModal();});
$('#menu-toggle').addEventListener('click',()=>$('.main-nav').classList.toggle('nav-open'));
document.addEventListener('click',e=>{if(e.target.closest('.main-nav a'))$('.main-nav').classList.remove('nav-open');});
$('#year').textContent=new Date().getFullYear();
window.addEventListener('hashchange',route);
(async()=>{if(supabase){await refreshUser();supabase.auth.onAuthStateChange(async()=>{await refreshUser();});}route();})();
