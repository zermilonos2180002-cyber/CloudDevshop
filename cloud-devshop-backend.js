/* Cloud Devshop backend bridge
   Firebase Authentication + Cloud Firestore + Supabase Storage.
*/
(async function () {
  const loadScript = (src) => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Не удалось загрузить библиотеку: ' + src));
    document.head.appendChild(s);
  });

  try {
    await loadScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
    await loadScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js');
    await loadScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js');
    await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js');
  } catch (e) {
    console.error(e);
    toast('Не удалось загрузить сервисы. Проверь подключение к интернету.');
    return;
  }

  const firebaseConfig = {
    apiKey: 'AIzaSyC0hc8eFTibPIsZd6HRzqDkAWFVg2BRPXk',
    authDomain: 'clouddevshop-b380e.firebaseapp.com',
    projectId: 'clouddevshop-b380e',
    storageBucket: 'clouddevshop-b380e.firebasestorage.app',
    messagingSenderId: '794878888198',
    appId: '1:794878888198:web:dea3d0052759da5d38f687'
  };

  const SUPABASE_URL = 'https://bbwyqrmmqqcomljqduni.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_UsFOgMZHRaf7MswJHSrp_g_45W7PC6l';
  const BUCKET = 'resources';

  if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();

  const storageClient = supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => {
      const user = auth.currentUser;
      return user ? await user.getIdToken() : null;
    }
  });

  let activeMessageUnsubscribe = null;
  let activeChatId = null;
  let busy = false;

  const say = (message) => toast(message);
  const userLabel = (u) => (u && (u.displayName || (u.email || '').split('@')[0])) || 'Creator';
  const safeName = (s) => String(s || 'resource').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 100);
  const showError = (e, fallback) => {
    console.error(e);
    say(fallback || e?.message || 'Произошла ошибка.');
  };

  Object.assign(words.ru, {
    signDesc: 'Войди через Google или почту, чтобы публиковать ресурсы и общаться с авторами.',
    googleNote: 'Вход защищён Firebase Authentication.',
    uploadNote: 'Файлы хранятся в Supabase Storage, а публикации доступны всем пользователям через Cloud Firestore.',
    fileTooBig: 'Файл превышает лимит 50 МБ.',
    downloadUnavailable: 'Для скачивания войди в аккаунт.'
  });
  Object.assign(words.uk, {
    signDesc: 'Увійди через Google або електронну пошту, щоб публікувати ресурси й спілкуватися з авторами.',
    googleNote: 'Вхід захищено Firebase Authentication.',
    uploadNote: 'Файли зберігаються в Supabase Storage, а публікації доступні всім через Cloud Firestore.',
    fileTooBig: 'Файл перевищує ліміт 50 МБ.',
    downloadUnavailable: 'Щоб завантажити файл, увійди в акаунт.'
  });
  Object.assign(words.en, {
    signDesc: 'Sign in with Google or email to publish resources and message creators.',
    googleNote: 'Sign-in is handled by Firebase Authentication.',
    uploadNote: 'Files are stored in Supabase Storage and listings are shared through Cloud Firestore.',
    fileTooBig: 'The file exceeds the 50 MB limit.',
    downloadUnavailable: 'Sign in to download this resource.'
  });

  function updateAccountButton() {
    $('#login').textContent = auth.currentUser ? userLabel(auth.currentUser) : t('signIn');
  }

  async function signedCover(path) {
    if (!path || !auth.currentUser) return '';
    const { data, error } = await storageClient.storage.from(BUCKET).createSignedUrl(path, 3600);
    if (error) {
      console.warn('Cover URL:', error.message);
      return '';
    }
    return data?.signedUrl || '';
  }

  async function loadListings() {
    try {
      const snap = await db.collection('listings').orderBy('createdAt', 'desc').limit(100).get();
      const rows = await Promise.all(snap.docs.map(async (doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          name: d.name || 'Untitled',
          desc: d.desc || '',
          cat: d.cat || 'tools',
          symbol: '📦',
          price: Number(d.price || 0),
          seller: d.sellerName || 'Creator',
          sellerId: d.ownerId || '',
          cover: await signedCover(d.coverPath),
          coverPath: d.coverPath || '',
          filePath: d.filePath || '',
          fileName: d.fileName || 'resource',
          createdAt: d.createdAt?.toMillis?.() || 0
        };
      }));
      listings = rows;
      render();
    } catch (e) {
      showError(e, 'Не удалось загрузить каталог из Firestore. Проверь правила Firestore.');
    }
  }

  window.render = function () {
    const q = $('#search').value.toLowerCase();
    const found = listings.filter(x =>
      (category === 'all' || x.cat === category) &&
      (x.name + ' ' + x.desc + ' ' + x.cat).toLowerCase().includes(q)
    );
    $('#count').textContent = found.length + ' ' +
      (lang === 'en' ? 'resources' : lang === 'uk' ? 'ресурсів' : 'ресурсов');
    $('#products').innerHTML = found.length ? found.map(x => `
      <article class="product">
        <div class="thumb">${x.cover
          ? `<img src="${esc(x.cover)}" alt="">`
          : `<span class="symbol">${x.coverPath ? '☁️' : '📦'}</span>`}
          <span class="price-tag ${x.price === 0 ? 'free' : ''}">${x.price === 0 ? t('free') : '€' + Number(x.price).toFixed(2)}</span>
        </div>
        <div class="product-body">
          <h3>${esc(x.name)}</h3><p class="desc">${esc(x.desc)}</p>
          <div class="meta"><span class="author"><span class="avatar">${esc((x.seller || '?')[0].toUpperCase())}</span>${esc(x.seller || t('creator'))}</span><span>☁ ${t('creator')}</span></div>
          <button class="btn ${x.price === 0 ? 'softbtn' : 'primary'}" onclick="${x.price === 0 ? `downloadItem('${x.id}')` : `startChat('${x.id}')`}">${x.price === 0 ? t('download') : t('buy')} →</button>
        </div>
      </article>`).join('') : `<div class="empty">${t('noResults')}</div>`;
  };

  window.openLogin = function (mode = 'signup') {
    authMode = mode;
    if (auth.currentUser) {
      modal(`<h2>${esc(userLabel(auth.currentUser))}</h2>
        <p>${esc(auth.currentUser.email || '')}</p>
        <button class="btn primary" style="width:100%;margin-top:14px" onclick="openPublish()">${t('publishBtn')}</button>
        <button class="plainbtn" style="width:100%;margin-top:9px" onclick="firebaseSignOut()">Выйти из аккаунта</button>`);
      return;
    }
    modal(`<h2>${t('signIn')}</h2><p>${t('signDesc')}</p>
      <button class="google" onclick="googleDemo()"><b>G</b>${t('google')}</button>
      <label class="field">${t('profile')}<input id="profileName" placeholder="CreatorName" maxlength="30"></label>
      <label class="field">${t('email')}<input id="accountEmail" type="email" autocomplete="email" placeholder="you@example.com"></label>
      <label class="field">${t('password')}<input id="accountPassword" type="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" minlength="6" placeholder="••••••••"></label>
      <button class="btn primary" style="width:100%;margin-top:14px" onclick="emailAuth()">${mode === 'signup' ? t('createAccount') : t('loginAccount')}</button>
      <button class="plainbtn" style="width:100%;margin-top:9px" onclick="openLogin('${mode === 'signup' ? 'login' : 'signup'}')">${mode === 'signup' ? t('switchAuth') : t('switchSignup')}</button>
      <div class="notice">${t('googleNote')}</div>`);
  };

  window.googleDemo = async function () {
    try {
      const provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await auth.signInWithPopup(provider);
      close();
    } catch (e) {
      showError(e, 'Не удалось войти через Google. Проверь Authorized domains в Firebase.');
    }
  };

  window.emailAuth = async function () {
    const name = $('#profileName').value.trim();
    const email = $('#accountEmail').value.trim();
    const password = $('#accountPassword').value;
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 6) {
      say(lang === 'en' ? 'Enter a valid email and a password of at least 6 characters.' : 'Укажи правильную почту и пароль минимум из 6 символов.');
      return;
    }
    try {
      if (authMode === 'signup') {
        const cred = await auth.createUserWithEmailAndPassword(email, password);
        if (name) await cred.user.updateProfile({ displayName: name });
        await cred.user.getIdToken(true);
      } else {
        await auth.signInWithEmailAndPassword(email, password);
      }
      close();
    } catch (e) {
      const messages = {
        'auth/email-already-in-use': 'Эта почта уже зарегистрирована. Выбери «Войти».',
        'auth/invalid-credential': 'Неверная почта или пароль.',
        'auth/weak-password': 'Пароль слишком простой.',
        'auth/invalid-email': 'Проверь адрес электронной почты.'
      };
      showError(e, messages[e.code] || 'Не удалось выполнить вход. Проверь настройки Firebase Authentication.');
    }
  };

  window.firebaseSignOut = async function () {
    try {
      await auth.signOut();
      close();
      say('Ты вышел из аккаунта.');
    } catch (e) { showError(e); }
  };

  window.openPublish = function () {
    if (!auth.currentUser) { openLogin('signup'); say(t('needLogin')); return; }
    modal(`<h2>${t('upload')}</h2>
      <label class="field">${t('name')}<input id="pName" maxlength="70" placeholder="My 3D model pack"></label>
      <label class="field">${t('description')}<textarea id="pDesc" maxlength="400" placeholder="What is included?"></textarea></label>
      <label class="field">${t('category')}<select id="pCat"><option value="3d">3D</option><option value="code">Code</option><option value="design">Design</option><option value="tools">Tools</option></select></label>
      <label class="field">${t('cover')}<input id="pCover" type="file" accept="image/*" onchange="previewCover(this)"></label>
      <img id="coverPreview" class="preview-upload" alt="Cover preview">
      <label class="field">${t('file')}<input id="pFile" type="file"></label>
      <label class="field">${t('price')}<input id="pPrice" type="number" min="0" max="9999" step="0.01" value="0"></label>
      <button class="btn primary" style="width:100%;margin-top:17px" onclick="publishItem()">${t('submit')}</button>
      <p class="hint">${t('uploadNote')}</p>`);
  };
