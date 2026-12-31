const firebaseConfig = {
            apiKey: "AIzaSyD9MLMEpqsTQkVCx-O1T7bIwqrWy8H2IuQ",
            authDomain: "note-wep-phone.firebaseapp.com",
            projectId: "note-wep-phone",
            storageBucket: "note-wep-phone.firebasestorage.app",
            messagingSenderId: "1075988728178",
            appId: "1:1075988728178:web:f6e2b0840cc46d2044b5eb",
            measurementId: "G-VF04XD6K57"
        };

        const isPlaceholder = !firebaseConfig.apiKey || firebaseConfig.apiKey === "YOUR_API_KEY";
        let auth = null, db = null, currentUser = null, unsubscribeSnap = null, saveTimer = null, applyingRemote = false;

        function mergeRecords(remoteRecords, localRecords) {
            const records = new Map();
            remoteRecords.forEach((item, index) => {
                const key = item && item.id != null ? String(item.id) : `remote-${index}`;
                records.set(key, item);
            });
            localRecords.forEach((item, index) => {
                const key = item && item.id != null ? String(item.id) : `local-${index}`;
                records.set(key, item);
            });
            return Array.from(records.values());
        }

        function setCloudUI(state, email = '') {
            const hDot = document.getElementById('header-status-dot');
            const sDot = document.getElementById('cloud-status-dot');
            const sEmail = document.getElementById('settings-user-email');
            const sStatus = document.getElementById('settings-cloud-status');
            const sBtn = document.getElementById('settings-auth-btn');
            const accountName = document.getElementById('account-menu-name');
            const accountEmail = document.getElementById('account-menu-email');
            const accountStatus = document.getElementById('account-menu-status');
            const accountAction = document.getElementById('account-menu-action');
            const userName = currentUser && (currentUser.displayName || currentUser.email || 'គណនី Firebase');
            if (accountName) accountName.textContent = userName || 'Local Mode (Offline)';
            if (accountEmail) accountEmail.textContent = currentUser && currentUser.displayName && currentUser.email
                ? currentUser.email
                : currentUser ? 'បានភ្ជាប់ Firebase' : 'ទិន្នន័យរក្សាទុកក្នុងឧបករណ៍នេះ';
            if (accountStatus) accountStatus.textContent = state === 'synced'
                ? 'បានភ្ជាប់ និង Sync ✓'
                : state === 'syncing'
                    ? 'កំពុង Sync...'
                    : currentUser
                        ? 'រក្សាទុកក្នុងម៉ាស៊ីនបាន · Sync ផ្អាក'
                        : 'Local Mode · Offline';
            if (accountAction) accountAction.textContent = currentUser ? 'ចាកចេញ' : 'ចូលគណនី';
            if (state === 'synced') {
                if (hDot) hDot.className = 'status-dot';
                if (sDot) sDot.className = 'status-dot';
                if (sEmail) sEmail.textContent = email || 'បានភ្ជាប់គណនី';
                if (sStatus) sStatus.textContent = 'Cloud Synced ✓';
                if (sBtn) sBtn.textContent = 'ចាកចេញ';
            } else if (state === 'syncing') {
                if (hDot) hDot.className = 'status-dot syncing';
                if (sDot) sDot.className = 'status-dot syncing';
                if (sStatus) sStatus.textContent = 'កំពុង Sync...';
            } else {
                if (hDot) hDot.className = 'status-dot offline';
                if (sDot) sDot.className = 'status-dot offline';
                if (sEmail) sEmail.textContent = 'Local Mode (Offline)';
                if (sStatus) sStatus.textContent = 'រក្សាទុកក្នុងឧបករណ៍នេះប៉ុណ្ណោះ';
                if (sBtn) sBtn.textContent = 'ចូលគណនី';
            }
        }

        function showAuthError(msg) {
            const el = document.getElementById('auth-error');
            el.textContent = msg;
            el.classList.remove('hidden');
        }
        function clearAuthError() {
            document.getElementById('auth-error').classList.add('hidden');
        }

        window.switchAuthTab = (tab) => {
            clearAuthError();
            const isLogin = tab === 'login';
            document.getElementById('auth-form-login').classList.toggle('hidden', !isLogin);
            document.getElementById('auth-form-register').classList.toggle('hidden', isLogin);
            document.getElementById('auth-tab-login').classList.toggle('active', isLogin);
            document.getElementById('auth-tab-register').classList.toggle('active', !isLogin);
        };

        window.continueInLocalMode = () => {
            document.getElementById('auth-overlay').classList.add('hidden');
            setCloudUI('offline');
            showToast('កំពុងប្រើ Local Mode (Offline)');
        };

        window.handleAuthAction = async () => {
            if (currentUser && auth) {
                try {
                    const { signOut } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
                    if (unsubscribeSnap) { unsubscribeSnap(); unsubscribeSnap = null; }
                    clearTimeout(saveTimer);
                    await signOut(auth);
                    currentUser = null;
                    setCloudUI('offline');
                    showToast('បានចាកចេញពីគណនី ✓');
                } catch (err) {
                    showAuthError('មិនអាចចាកចេញពីគណនីបានទេ៖ ' + err.message);
                }
            } else {
                clearAuthError();
                document.getElementById('auth-overlay').classList.remove('hidden');
            }
        };

        window.handleEmailLogin = async (e) => {
            e.preventDefault();
            showAuthError('សូមបញ្ចូល firebaseConfig ជាមុនសិន ឬចុច «ប្រើបណ្ដោះអាសន្ន (Local Mode)»');
        };
        window.handleEmailRegister = async (e) => {
            e.preventDefault();
            showAuthError('សូមបញ្ចូល firebaseConfig ជាមុនសិន ឬចុច «ប្រើបណ្ដោះអាសន្ន (Local Mode)»');
        };
        window.handleGoogleSignIn = () => showAuthError('សូមបញ្ចូល firebaseConfig ជាមុនសិន ឬចុច «ប្រើបណ្ដោះអាសន្ន (Local Mode)»');
        window.handleForgotPassword = () => showAuthError('សូមបញ្ចូល firebaseConfig ជាមុនសិន');

        if (isPlaceholder) {
            document.getElementById('firebase-setup-notice').classList.remove('hidden');
            setCloudUI('offline');
        } else {
            try {
                const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
                const { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, sendPasswordResetEmail } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
                const { getFirestore, doc, getDoc, setDoc, onSnapshot } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");

                const app = initializeApp(firebaseConfig);
                auth = getAuth(app);
                db = getFirestore(app);

                window.scheduleCloudSave = () => {
                    if (!currentUser || !db || applyingRemote) return;
                    setCloudUI('syncing');
                    clearTimeout(saveTimer);
                    saveTimer = setTimeout(async () => {
                        try {
                            await setDoc(doc(db, 'users', currentUser.uid, 'appData', 'main'), {
                                tasks: appData.tasks,
                                plans: appData.plans,
                                notes: appData.notes,
                                trash: appData.trash,
                                settings: appData.settings,
                                theme: appData.theme,
                                updatedAt: Date.now()
                            }, { merge: true });
                            setCloudUI('synced', currentUser.email || currentUser.displayName || 'គណនី');
                        } catch (err) {
                            console.error('Firestore sync failed:', err);
                            setCloudUI('offline');
                            showToast('Sync មិនបានទេ។ ទិន្នន័យនៅតែរក្សាទុកក្នុងឧបករណ៍នេះ។');
                        }
                    }, 600);
                };

                onAuthStateChanged(auth, async (user) => {
                    if (!user) {
                        currentUser = null;
                        if (unsubscribeSnap) { unsubscribeSnap(); unsubscribeSnap = null; }
                        setCloudUI('offline');
                        document.getElementById('auth-overlay').classList.remove('hidden');
                        return;
                    }
                    currentUser = user;
                    document.getElementById('auth-overlay').classList.add('hidden');
                    setCloudUI('syncing', user.email || user.displayName || 'គណនី');
                    const ref = doc(db, 'users', user.uid, 'appData', 'main');
                    let cloudData;
                    try {
                        const snap = await getDoc(ref);
                        cloudData = snap.exists() ? snap.data() : {};
                        const mergedData = {
                            ...cloudData,
                            tasks: mergeRecords(Array.isArray(cloudData.tasks) ? cloudData.tasks : [], appData.tasks),
                            plans: mergeRecords(Array.isArray(cloudData.plans) ? cloudData.plans : [], appData.plans),
                            notes: mergeRecords(Array.isArray(cloudData.notes) ? cloudData.notes : [], appData.notes),
                            trash: mergeRecords(Array.isArray(cloudData.trash) ? cloudData.trash : [], appData.trash),
                            settings: cloudData.settings
                                ? { ...appData.settings, ...cloudData.settings }
                                : appData.settings,
                            theme: cloudData.theme || appData.theme,
                            updatedAt: Date.now()
                        };
                        const localDataBeforeSync = appData;
                        appData = { ...appData, ...mergedData };
                        try {
                            window.persistLocalData(snap.exists());
                        } catch (err) {
                            appData = localDataBeforeSync;
                            throw err;
                        }

                        const hasLocalRecords = ['tasks', 'plans', 'notes', 'trash'].some((key) =>
                            JSON.stringify(mergedData[key]) !== JSON.stringify(cloudData[key] || [])
                        );
                        if (!snap.exists() || hasLocalRecords) {
                            await setDoc(ref, mergedData, { merge: true });
                        }
                    } catch (err) {
                        console.error('Firestore initial sync failed:', err);
                        setCloudUI('offline');
                        showToast('មិនអាច Sync ទិន្នន័យបានទេ។ ទិន្នន័យក្នុងឧបករណ៍មិនត្រូវបានលុបទេ។');
                        return;
                    }

                    if (unsubscribeSnap) unsubscribeSnap();
                    unsubscribeSnap = onSnapshot(ref, (snap) => {
                        if (!snap.exists()) return;
                        const r = snap.data();
                        applyingRemote = true;
                        const localDataBeforeSnapshot = { ...appData };
                        try {
                            if (Array.isArray(r.tasks)) appData.tasks = r.tasks;
                            if (Array.isArray(r.plans)) appData.plans = r.plans;
                            if (Array.isArray(r.notes)) appData.notes = r.notes;
                            if (Array.isArray(r.trash)) appData.trash = r.trash;
                            if (r.settings) appData.settings = { ...appData.settings, ...r.settings };
                            if (r.theme) appData.theme = r.theme;
                            window.persistLocalData(true);
                            applyTheme();
                            renderAll();
                            setCloudUI('synced', user.email || user.displayName || 'គណនី');
                        } catch (err) {
                            Object.assign(appData, localDataBeforeSnapshot);
                            applyTheme();
                            renderAll();
                            console.error('Unable to persist cloud data locally:', err);
                            setCloudUI('offline');
                            showToast('មិនអាចរក្សាទុកទិន្នន័យពី cloud ក្នុងឧបករណ៍បានទេ។ ទិន្នន័យចាស់នៅតែមាន។');
                        } finally {
                            applyingRemote = false;
                        }
                    }, (err) => {
                        console.error('Firestore listener failed:', err);
                        setCloudUI('offline');
                        showToast('ការតភ្ជាប់ Sync បានផ្អាក។ ទិន្នន័យនៅតែមានក្នុងឧបករណ៍នេះ។');
                    });
                });

                window.handleEmailLogin = async (e) => {
                    e.preventDefault();
                    clearAuthError();
                    try {
                        await signInWithEmailAndPassword(auth, document.getElementById('login-email').value.trim(), document.getElementById('login-password').value);
                        showToast('ចូលគណនីជោគជ័យ! ✓');
                    } catch (err) { showAuthError('អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ៖ ' + err.message); }
                };

                window.handleEmailRegister = async (e) => {
                    e.preventDefault();
                    clearAuthError();
                    try {
                        await createUserWithEmailAndPassword(auth, document.getElementById('register-email').value.trim(), document.getElementById('register-password').value);
                        showToast('បង្កើតគណនីជោគជ័យ! ✓');
                    } catch (err) { showAuthError('មិនអាចបង្កើតគណនីបានទេ៖ ' + err.message); }
                };

                window.handleGoogleSignIn = async () => {
                    clearAuthError();
                    try {
                        await signInWithPopup(auth, new GoogleAuthProvider());
                        showToast('ចូលជាមួយ Google ជោគជ័យ! ✓');
                    } catch (err) { showAuthError('មិនអាចចូលជាមួយ Google បានទេ៖ ' + err.message); }
                };

                window.handleForgotPassword = async () => {
                    clearAuthError();
                    const email = document.getElementById('login-email').value.trim();
                    if (!email) { showAuthError('សូមវាយអ៊ីមែលជាមុនសិន'); return; }
                    try {
                        await sendPasswordResetEmail(auth, email);
                        showToast('បានផ្ញើតំណភ្ជាប់កំណត់ពាក្យសម្ងាត់ថ្មីទៅអ៊ីមែលហើយ ✓');
                    } catch (err) { showAuthError('មិនអាចផ្ញើអ៊ីមែលបានទេ៖ ' + err.message); }
                };
            } catch (err) {
                console.warn('Firebase offline/failed:', err);
                setCloudUI('offline');
            }
        }