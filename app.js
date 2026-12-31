const STORAGE_KEY = 'khmer_note_task_app_v3';
const BACKUP_KEY = `${STORAGE_KEY}_backup`;
const RECOVERY_KEY = `${STORAGE_KEY}_recovery`;
        const defaultData = {
            tasks: [],
            plans: [],
            notes: [],
            trash: [],
            theme: 'light',
            pin: '',
            settings: { notifications: false }
        };

        let storageRecoveryRequired = false;
        let appData = loadData();
        let currentTab = 'tasks';
        let currentTag = 'all';
        let taskStatusFilter = 'all';
        let expandedSubtasks = {};
        let selectedNoteColor = 'default';
        let checklistEditorItems = [];
        let pinBuffer = '';
        let notifiedIds = new Set();

        // Embedded PWA Manifest
        (function initPWA() {
            try {
                const manifest = {
                    name: 'កត់ចំណាំ & ការងារ',
                    short_name: 'កត់ចំណាំ',
                    start_url: './',
                    display: 'standalone',
                    background_color: '#F4F6FB',
                    theme_color: '#4F46E5'
                };
                const blob = new Blob([JSON.stringify(manifest)], { type: 'application/json' });
                document.getElementById('pwa-manifest').href = URL.createObjectURL(blob);
            } catch (e) {}
        })();

        function normalizeData(parsed) {
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                throw new Error('Saved data is not an object');
            }
            ['tasks', 'plans', 'notes', 'trash'].forEach((key) => {
                if (parsed[key] !== undefined && !Array.isArray(parsed[key])) {
                    throw new Error(`Saved ${key} data is invalid`);
                }
            });
            if (parsed.settings !== undefined && (!parsed.settings || typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) {
                throw new Error('Saved settings are invalid');
            }
            return {
                ...structuredClone(defaultData),
                ...parsed,
                tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
                plans: Array.isArray(parsed.plans) ? parsed.plans : [],
                notes: Array.isArray(parsed.notes) ? parsed.notes : [],
                trash: Array.isArray(parsed.trash) ? parsed.trash : [],
                theme: parsed.theme === 'dark' ? 'dark' : 'light',
                pin: typeof parsed.pin === 'string' ? parsed.pin : '',
                settings: { ...defaultData.settings, ...parsed.settings }
            };
        }

        function loadData() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (raw) {
                    try {
                        return normalizeData(JSON.parse(raw));
                    } catch (error) {
                        console.error('Saved data is invalid:', error);
                    }
                }

                const backup = localStorage.getItem(BACKUP_KEY);
                if (backup) {
                    const recoveredData = normalizeData(JSON.parse(backup));
                    try {
                        if (raw) localStorage.setItem(RECOVERY_KEY, raw);
                        localStorage.setItem(STORAGE_KEY, backup);
                        showToast('បានស្តារទិន្នន័យពី backup ដោយស្វ័យប្រវត្តិ ✓');
                    } catch (error) {
                        storageRecoveryRequired = true;
                        console.error('Unable to restore local backup:', error);
                        showToast('បានអាន backup ប៉ុន្តែរក្សាទុកមិនបានទេ។ សូមបង្កើនទំហំផ្ទុក។');
                    }
                    return recoveredData;
                }

                if (raw) {
                    storageRecoveryRequired = true;
                    showToast('ទិន្នន័យមិនអាចអានបានទេ។ យើងបានរក្សាទុកឯកសារដើម ដើម្បីកុំឱ្យបាត់បង់។');
                }
                return structuredClone(defaultData);
            } catch (e) {
                storageRecoveryRequired = true;
                console.error('Unable to load saved data:', e);
                showToast('មិនអាចអានទិន្នន័យក្នុងឧបករណ៍បានទេ។ សូមពិនិត្យការកំណត់ផ្ទុកទិន្នន័យ។');
                return structuredClone(defaultData);
            }
        }

        function persistLocalData(allowRecovery = false) {
            const recoveryWasRequired = storageRecoveryRequired;
            if (storageRecoveryRequired) {
                if (!allowRecovery) throw new Error('Local data recovery is required before saving');
                const damagedData = localStorage.getItem(STORAGE_KEY);
                if (damagedData) localStorage.setItem(RECOVERY_KEY, damagedData);
                storageRecoveryRequired = false;
            }
            try {
                const serialized = JSON.stringify(appData);
                const previous = localStorage.getItem(STORAGE_KEY);
                if (previous && previous !== serialized) {
                    let previousIsValid = true;
                    try {
                        normalizeData(JSON.parse(previous));
                    } catch (error) {
                        previousIsValid = false;
                        console.error('Previous saved data was invalid; keeping the existing backup:', error);
                    }
                    if (previousIsValid) localStorage.setItem(BACKUP_KEY, previous);
                }
                localStorage.setItem(STORAGE_KEY, serialized);
            } catch (error) {
                storageRecoveryRequired = recoveryWasRequired;
                throw error;
            }
        }

        window.persistLocalData = persistLocalData;

        function saveData(msg = '') {
            try {
                persistLocalData();
                flashAutoSave();
                if (typeof window.scheduleCloudSave === 'function') window.scheduleCloudSave();
                if (msg) showToast(msg);
            } catch (e) {
                console.error('Save error:', e);
                showToast('រក្សាទុកមិនបានទេ។ ទិន្នន័យចាស់ត្រូវបានរក្សាទុកដដែល។');
            }
        }

        function restoreLocalBackup() {
            const currentData = { ...appData };
            const wasRecoveryRequired = storageRecoveryRequired;
            try {
                const backup = localStorage.getItem(BACKUP_KEY);
                if (!backup) {
                    showToast('មិនទាន់មាន backup សម្រាប់ស្តារទេ។');
                    return;
                }
                const restoredData = normalizeData(JSON.parse(backup));
                Object.assign(appData, restoredData);
                persistLocalData(true);
                applyTheme();
                renderAll();
                if (typeof window.scheduleCloudSave === 'function') window.scheduleCloudSave();
                showToast('បានស្តារទិន្នន័យពី backup ✓');
            } catch (error) {
                Object.assign(appData, currentData);
                storageRecoveryRequired = wasRecoveryRequired;
                applyTheme();
                renderAll();
                console.error('Backup restore failed:', error);
                showToast('ស្តារ backup មិនបានទេ។ ទិន្នន័យបច្ចុប្បន្នត្រូវបានរក្សាទុកដដែល។');
            }
        }

        function flashAutoSave() {
            const el = document.getElementById('header-status-text');
            if (!el) return;
            el.textContent = 'បានរក្សាទុក ✓';
            clearTimeout(window.__saveLabelTimer);
            window.__saveLabelTimer = setTimeout(() => {
                el.textContent = 'រក្សាទុកស្វ័យប្រវត្តិ';
            }, 1500);
        }

        window.toggleAccountMenu = () => {
            const menu = document.getElementById('account-menu');
            const button = document.getElementById('account-menu-toggle');
            const isOpening = menu.classList.contains('hidden');
            menu.classList.toggle('hidden', !isOpening);
            button.setAttribute('aria-expanded', String(isOpening));
        };

        window.closeAccountMenu = (restoreFocus = false) => {
            document.getElementById('account-menu').classList.add('hidden');
            document.getElementById('account-menu-toggle').setAttribute('aria-expanded', 'false');
            if (restoreFocus) document.getElementById('account-menu-toggle').focus();
        };

        document.addEventListener('click', (event) => {
            const profileControl = document.querySelector('.profile-control');
            if (profileControl && !profileControl.contains(event.target)) window.closeAccountMenu();
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !document.getElementById('account-menu').classList.contains('hidden')) {
                window.closeAccountMenu(true);
            }
        });

        function showToast(msg) {
            const t = document.getElementById('toast');
            document.getElementById('toast-msg').textContent = msg;
            t.classList.remove('hidden');
            clearTimeout(window.__toastTimer);
            window.__toastTimer = setTimeout(() => t.classList.add('hidden'), 2400);
        }

        function escapeHTML(str = '') {
            return String(str).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
        }

        function uid() {
            return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        }

        /* ==================== THEME ==================== */
        function applyTheme() {
            document.documentElement.setAttribute('data-theme', appData.theme);
            const isDark = appData.theme === 'dark';
            document.getElementById('theme-icon-moon').classList.toggle('hidden', isDark);
            document.getElementById('theme-icon-sun').classList.toggle('hidden', !isDark);
        }

        function toggleTheme() {
            appData.theme = appData.theme === 'dark' ? 'light' : 'dark';
            applyTheme();
            saveData();
        }

        /* ==================== NAVIGATION & MODALS ==================== */
        function switchTab(tab) {
            currentTab = tab;
            ['tasks', 'plans', 'notes'].forEach(t => {
                document.getElementById(`section-${t}`).classList.toggle('hidden', t !== tab);
            });
            document.querySelectorAll('.nav-item').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.tab === tab);
            });
            renderAll();
        }

        function setTagFilter(tag) {
            currentTag = tag;
            document.querySelectorAll('#tag-chips .chip').forEach(c => {
                c.classList.toggle('active', c.dataset.tag === tag);
            });
            renderAll();
        }

        function setTaskStatusFilter(status) {
            taskStatusFilter = status;
            document.querySelectorAll('.filter-pill').forEach(p => {
                p.classList.toggle('active', p.dataset.status === status);
            });
            renderTasks();
        }

        function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
        function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

        function openAddForCurrentTab() {
            if (currentTab === 'tasks') openTaskModal();
            else if (currentTab === 'plans') openPlanModal();
            else openNoteModal();
        }

        /* ==================== DUE DATE HELPER ==================== */
        function getDueInfo(dateStr, timeStr, done) {
            if (!dateStr || done) return null;
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const due = new Date(dateStr + 'T00:00:00');
            const diffDays = Math.round((due - today) / 86400000);
            const timePart = timeStr ? ` ${timeStr}` : '';
            if (diffDays < 0) return { label: `ហួស ${Math.abs(diffDays)} ថ្ងៃ${timePart}`, cls: 'badge-danger', overdue: true };
            if (diffDays === 0) return { label: `ថ្ងៃនេះ!${timePart}`, cls: 'badge-warning', today: true };
            if (diffDays <= 3) return { label: `នៅសល់ ${diffDays} ថ្ងៃ${timePart}`, cls: 'badge-warning' };
            return { label: `${dateStr}${timePart}`, cls: '' };
        }

        /* ==================== TASKS ==================== */
        function openTaskModal(id = '') {
            document.getElementById('task-id').value = id;
            if (id) {
                const t = appData.tasks.find(x => x.id === id);
                if (!t) return;
                document.getElementById('task-modal-title').textContent = 'កែប្រែការងារ';
                document.getElementById('task-title').value = t.title;
                document.getElementById('task-priority').value = t.priority || 'medium';
                document.getElementById('task-tag').value = t.tag || 'ការងារ';
                document.getElementById('task-due-date').value = t.dueDate || '';
                document.getElementById('task-due-time').value = t.dueTime || '';
            } else {
                document.getElementById('task-modal-title').textContent = 'បន្ថែមការងារថ្មី';
                document.getElementById('task-title').value = '';
                document.getElementById('task-priority').value = 'medium';
                document.getElementById('task-tag').value = currentTag !== 'all' ? currentTag : 'ការងារ';
                document.getElementById('task-due-date').value = '';
                document.getElementById('task-due-time').value = '';
            }
            openModal('task-modal');
        }

        function saveTaskForm(e) {
            e.preventDefault();
            const id = document.getElementById('task-id').value;
            const payload = {
                title: document.getElementById('task-title').value.trim(),
                priority: document.getElementById('task-priority').value,
                tag: document.getElementById('task-tag').value,
                dueDate: document.getElementById('task-due-date').value,
                dueTime: document.getElementById('task-due-time').value
            };
            if (!payload.title) return;
            if (id) {
                const idx = appData.tasks.findIndex(x => x.id === id);
                if (idx >= 0) appData.tasks[idx] = { ...appData.tasks[idx], ...payload };
                saveData('បានកែប្រែការងារ ✓');
            } else {
                appData.tasks.unshift({ id: uid(), done: false, subtasks: [], createdAt: Date.now(), ...payload });
                saveData('បានបន្ថែមការងារ ✓');
            }
            closeModal('task-modal');
            renderTasks();
        }

        function toggleTaskDone(id) {
            const t = appData.tasks.find(x => x.id === id);
            if (!t) return;
            t.done = !t.done;
            saveData();
            renderTasks();
        }

        function toggleSubtasksExpand(id) {
            expandedSubtasks[id] = !expandedSubtasks[id];
            renderTasks();
        }

        function addSubtask(taskId) {
            const input = document.getElementById(`subtask-input-${taskId}`);
            if (!input || !input.value.trim()) return;
            const t = appData.tasks.find(x => x.id === taskId);
            if (!t) return;
            if (!Array.isArray(t.subtasks)) t.subtasks = [];
            t.subtasks.push({ id: uid(), text: input.value.trim(), done: false });
            saveData();
            renderTasks();
        }

        function toggleSubtask(taskId, subId) {
            const t = appData.tasks.find(x => x.id === taskId);
            if (!t || !t.subtasks) return;
            const s = t.subtasks.find(x => x.id === subId);
            if (s) s.done = !s.done;
            saveData();
            renderTasks();
        }

        function deleteSubtask(taskId, subId) {
            const t = appData.tasks.find(x => x.id === taskId);
            if (!t || !t.subtasks) return;
            t.subtasks = t.subtasks.filter(x => x.id !== subId);
            saveData();
            renderTasks();
        }

        function moveToTrash(type, id) {
            let item = null;
            if (type === 'task') {
                item = appData.tasks.find(x => x.id === id);
                appData.tasks = appData.tasks.filter(x => x.id !== id);
            } else if (type === 'plan') {
                item = appData.plans.find(x => x.id === id);
                appData.plans = appData.plans.filter(x => x.id !== id);
            } else if (type === 'note') {
                item = appData.notes.find(x => x.id === id);
                appData.notes = appData.notes.filter(x => x.id !== id);
            }
            if (item) {
                appData.trash.unshift({ trashId: uid(), type, item, deletedAt: Date.now() });
                saveData('បានផ្ទេរទៅបញ្ជីសំរាម');
                renderAll();
            }
        }

        function renderTasks() {
            const q = document.getElementById('search-input').value.trim().toLowerCase();
            const total = appData.tasks.length;
            const doneCount = appData.tasks.filter(t => t.done).length;
            const pct = total ? Math.round((doneCount / total) * 100) : 0;
            document.getElementById('tasks-progress-text').textContent = `${doneCount}/${total} (${pct}%)`;
            document.getElementById('tasks-progress-bar').style.width = `${pct}%`;

            const overdueCount = appData.tasks.filter(t => {
                const d = getDueInfo(t.dueDate, t.dueTime, t.done);
                return d && d.overdue;
            }).length;
            const todayCount = appData.tasks.filter(t => {
                const d = getDueInfo(t.dueDate, t.dueTime, t.done);
                return d && d.today;
            }).length;
            const banner = document.getElementById('due-warning-banner');
            if (overdueCount > 0 || todayCount > 0) {
                banner.classList.remove('hidden');
                const parts = [];
                if (overdueCount > 0) parts.push(`ហួសកំណត់ ${overdueCount} ការងារ`);
                if (todayCount > 0) parts.push(`ដល់ថ្ងៃកំណត់ថ្ងៃនេះ ${todayCount} ការងារ`);
                banner.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><span>${parts.join(' • ')}</span>`;
            } else {
                banner.classList.add('hidden');
            }

            const filtered = appData.tasks.filter(t => {
                if (currentTag !== 'all' && t.tag !== currentTag) return false;
                if (taskStatusFilter === 'pending' && t.done) return false;
                if (taskStatusFilter === 'done' && !t.done) return false;
                if (q && !t.title.toLowerCase().includes(q)) return false;
                return true;
            });

            const container = document.getElementById('tasks-list');
            if (!filtered.length) {
                container.innerHTML = `<div class="empty-state"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg><div>មិនទាន់មានការងារត្រូវធ្វើទេ។ ចុចប៊ូតុង <b>+</b> ដើម្បីបន្ថែម!</div></div>`;
                return;
            }

            const pMap = {
                high: { label: 'សំខាន់បំផុត', cls: 'badge-danger' },
                medium: { label: 'មធ្យម', cls: 'badge-warning' },
                low: { label: 'ធម្មតា', cls: 'badge-success' }
            };

            container.innerHTML = filtered.map(t => {
                const p = pMap[t.priority] || pMap.medium;
                const due = getDueInfo(t.dueDate, t.dueTime, t.done);
                const subs = Array.isArray(t.subtasks) ? t.subtasks : [];
                const subDone = subs.filter(s => s.done).length;
                const isExp = !!expandedSubtasks[t.id];

                return `
                <div class="card ${t.done ? 'done' : ''}">
                    <div class="card-top">
                        <button type="button" class="check-circle ${t.done ? 'checked' : ''}" onclick="toggleTaskDone('${t.id}')">
                            ${t.done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
                        </button>
                        <div class="card-body">
                            <h3 class="card-title">${escapeHTML(t.title)}</h3>
                            <div class="badges">
                                <span class="badge ${p.cls}">${p.label}</span>
                                <span class="badge badge-primary">#${escapeHTML(t.tag || 'ការងារ')}</span>
                                ${due ? `<span class="badge ${due.cls}">${escapeHTML(due.label)}</span>` : ''}
                                ${subs.length ? `<span class="badge">${subDone}/${subs.length} ជំហាន</span>` : ''}
                            </div>
                        </div>
                    </div>
                    ${isExp ? `
                        <div class="subtasks-wrap">
                            ${subs.map(s => `
                                <div class="subtask-item ${s.done ? 'done' : ''}">
                                    <input type="checkbox" ${s.done ? 'checked' : ''} onchange="toggleSubtask('${t.id}','${s.id}')">
                                    <span style="flex:1;">${escapeHTML(s.text)}</span>
                                    <button type="button" style="color:var(--danger);font-size:13px;" onclick="deleteSubtask('${t.id}','${s.id}')">✕</button>
                                </div>
                            `).join('')}
                            <div class="subtask-add-row">
                                <input type="text" id="subtask-input-${t.id}" placeholder="បន្ថែមកិច្ចការតូច..." onkeydown="if(event.key==='Enter'){event.preventDefault();addSubtask('${t.id}');}">
                                <button type="button" class="mini-btn primary" onclick="addSubtask('${t.id}')">បន្ថែម</button>
                            </div>
                        </div>
                    ` : ''}
                    <div class="card-actions">
                        <button type="button" class="mini-btn" onclick="toggleSubtasksExpand('${t.id}')">ជំហាន (${subs.length})</button>
                        <button type="button" class="mini-btn" onclick="openTaskModal('${t.id}')">កែប្រែ</button>
                        <button type="button" class="mini-btn danger" onclick="moveToTrash('task','${t.id}')">លុប</button>
                    </div>
                </div>`;
            }).join('');
        }

        /* ==================== PLANS ==================== */
        function openPlanModal(id = '') {
            document.getElementById('plan-id').value = id;
            if (id) {
                const p = appData.plans.find(x => x.id === id);
                if (!p) return;
                document.getElementById('plan-modal-title').textContent = 'កែប្រែផែនការ';
                document.getElementById('plan-title').value = p.title;
                document.getElementById('plan-desc').value = p.desc || '';
                document.getElementById('plan-date').value = p.date || '';
                document.getElementById('plan-tag').value = p.tag || 'ការងារ';
            } else {
                document.getElementById('plan-modal-title').textContent = 'បន្ថែមផែនការបន្ទាប់';
                document.getElementById('plan-title').value = '';
                document.getElementById('plan-desc').value = '';
                document.getElementById('plan-date').value = '';
                document.getElementById('plan-tag').value = currentTag !== 'all' ? currentTag : 'ការងារ';
            }
            openModal('plan-modal');
        }

        function savePlanForm(e) {
            e.preventDefault();
            const id = document.getElementById('plan-id').value;
            const payload = {
                title: document.getElementById('plan-title').value.trim(),
                desc: document.getElementById('plan-desc').value.trim(),
                date: document.getElementById('plan-date').value,
                tag: document.getElementById('plan-tag').value
            };
            if (!payload.title) return;
            if (id) {
                const idx = appData.plans.findIndex(x => x.id === id);
                if (idx >= 0) appData.plans[idx] = { ...appData.plans[idx], ...payload };
                saveData('បានកែប្រែផែនការ ✓');
            } else {
                appData.plans.unshift({ id: uid(), createdAt: Date.now(), ...payload });
                saveData('បានបន្ថែមផែនការ ✓');
            }
            closeModal('plan-modal');
            renderPlans();
        }

        function promotePlanToTask(id) {
            const p = appData.plans.find(x => x.id === id);
            if (!p) return;
            appData.tasks.unshift({
                id: uid(),
                title: p.title,
                priority: 'medium',
                tag: p.tag || 'ការងារ',
                dueDate: p.date || '',
                dueTime: '',
                done: false,
                subtasks: [],
                createdAt: Date.now()
            });
            appData.plans = appData.plans.filter(x => x.id !== id);
            saveData('បានផ្ទេរទៅការងារត្រូវធ្វើ ✓');
            renderAll();
        }

        function renderPlans() {
            const q = document.getElementById('search-input').value.trim().toLowerCase();
            const filtered = appData.plans.filter(p => {
                if (currentTag !== 'all' && p.tag !== currentTag) return false;
                if (q && !(p.title + ' ' + (p.desc || '')).toLowerCase().includes(q)) return false;
                return true;
            });
            const container = document.getElementById('plans-list');
            if (!filtered.length) {
                container.innerHTML = `<div class="empty-state"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg><div>មិនទាន់មានផែនការបន្ទាប់ទេ។</div></div>`;
                return;
            }
            container.innerHTML = filtered.map(p => `
                <div class="card">
                    <h3 class="card-title">${escapeHTML(p.title)}</h3>
                    ${p.desc ? `<p class="card-desc">${escapeHTML(p.desc)}</p>` : ''}
                    <div class="badges">
                        <span class="badge badge-primary">#${escapeHTML(p.tag || 'ការងារ')}</span>
                        ${p.date ? `<span class="badge">${escapeHTML(p.date)}</span>` : ''}
                    </div>
                    <div class="card-actions">
                        <button type="button" class="mini-btn primary" onclick="promotePlanToTask('${p.id}')">ផ្ទេរទៅការងារ</button>
                        <button type="button" class="mini-btn" onclick="openPlanModal('${p.id}')">កែប្រែ</button>
                        <button type="button" class="mini-btn danger" onclick="moveToTrash('plan','${p.id}')">លុប</button>
                    </div>
                </div>
            `).join('');
        }

        /* ==================== NOTES ==================== */
        function selectNoteColor(color) {
            selectedNoteColor = color;
            document.querySelectorAll('#note-color-swatches .swatch').forEach(s => {
                s.classList.toggle('active', s.dataset.color === color);
            });
        }

        function toggleNoteModeUI() {
            const mode = document.getElementById('note-mode').value;
            document.getElementById('note-text-field').classList.toggle('hidden', mode !== 'text');
            document.getElementById('note-checklist-field').classList.toggle('hidden', mode !== 'checklist');
        }

        function renderChecklistEditor() {
            const el = document.getElementById('note-checklist-editor');
            el.innerHTML = checklistEditorItems.map((it, idx) => `
                <div style="display:flex;gap:6px;align-items:center;">
                    <input type="checkbox" ${it.done ? 'checked' : ''} onchange="checklistEditorItems[${idx}].done=this.checked">
                    <input type="text" class="input" style="padding:8px 10px;" value="${escapeHTML(it.text)}" placeholder="បញ្ចូលចំណុច..." oninput="checklistEditorItems[${idx}].text=this.value">
                    <button type="button" class="mini-btn danger" onclick="checklistEditorItems.splice(${idx},1);renderChecklistEditor();">✕</button>
                </div>
            `).join('');
        }

        function addChecklistEditorRow() {
            checklistEditorItems.push({ id: uid(), text: '', done: false });
            renderChecklistEditor();
        }

        function openNoteModal(id = '') {
            document.getElementById('note-id').value = id;
            if (id) {
                const n = appData.notes.find(x => x.id === id);
                if (!n) return;
                document.getElementById('note-modal-title').textContent = 'កែប្រែចំណាំ';
                document.getElementById('note-title').value = n.title;
                document.getElementById('note-tag').value = n.tag || 'ទូទៅ';
                document.getElementById('note-mode').value = n.mode || 'text';
                document.getElementById('note-content').value = n.content || '';
                checklistEditorItems = Array.isArray(n.checklist) ? structuredClone(n.checklist) : [];
                selectNoteColor(n.color || 'default');
            } else {
                document.getElementById('note-modal-title').textContent = 'បន្ថែមចំណាំប្រចាំថ្ងៃ';
                document.getElementById('note-title').value = '';
                document.getElementById('note-tag').value = currentTag !== 'all' ? currentTag : 'ទូទៅ';
                document.getElementById('note-mode').value = 'text';
                document.getElementById('note-content').value = '';
                checklistEditorItems = [{ id: uid(), text: '', done: false }];
                selectNoteColor('default');
            }
            toggleNoteModeUI();
            renderChecklistEditor();
            openModal('note-modal');
        }

        function saveNoteForm(e) {
            e.preventDefault();
            const id = document.getElementById('note-id').value;
            const mode = document.getElementById('note-mode').value;
            const payload = {
                title: document.getElementById('note-title').value.trim(),
                tag: document.getElementById('note-tag').value,
                mode,
                content: document.getElementById('note-content').value,
                checklist: mode === 'checklist' ? checklistEditorItems.filter(i => i.text.trim()) : [],
                color: selectedNoteColor
            };
            if (!payload.title) return;
            if (id) {
                const idx = appData.notes.findIndex(x => x.id === id);
                if (idx >= 0) appData.notes[idx] = { ...appData.notes[idx], ...payload };
                saveData('បានកែប្រែចំណាំ ✓');
            } else {
                appData.notes.unshift({ id: uid(), pinned: false, createdAt: Date.now(), ...payload });
                saveData('បានរក្សាទុកចំណាំ ✓');
            }
            closeModal('note-modal');
            renderNotes();
        }

        function toggleNotePin(id) {
            const n = appData.notes.find(x => x.id === id);
            if (!n) return;
            n.pinned = !n.pinned;
            saveData();
            renderNotes();
        }

        function toggleNoteChecklistItem(noteId, itemId) {
            const n = appData.notes.find(x => x.id === noteId);
            if (!n || !n.checklist) return;
            const item = n.checklist.find(i => i.id === itemId);
            if (item) item.done = !item.done;
            saveData();
            renderNotes();
        }

        function renderNotes() {
            const q = document.getElementById('search-input').value.trim().toLowerCase();
            const filtered = appData.notes
                .filter(n => {
                    if (currentTag !== 'all' && n.tag !== currentTag) return false;
                    const textBlob = (n.title + ' ' + (n.content || '') + ' ' + (n.checklist || []).map(i => i.text).join(' ')).toLowerCase();
                    if (q && !textBlob.includes(q)) return false;
                    return true;
                })
                .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

            const container = document.getElementById('notes-list');
            if (!filtered.length) {
                container.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><div>មិនទាន់មានកត់ចំណាំទេ។</div></div>`;
                return;
            }

            container.innerHTML = filtered.map(n => `
                <div class="card note-${escapeHTML(n.color || 'default')}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;">
                        <h3 class="card-title" style="margin:0;">${n.pinned ? '📌 ' : ''}${escapeHTML(n.title)}</h3>
                    </div>
                    ${n.mode === 'checklist' && Array.isArray(n.checklist)
                        ? `<div style="margin-bottom:8px;">${n.checklist.map(it => `
                            <label class="checklist-row ${it.done ? 'done' : ''}">
                                <input type="checkbox" ${it.done ? 'checked' : ''} onchange="toggleNoteChecklistItem('${n.id}','${it.id}')">
                                <span>${escapeHTML(it.text)}</span>
                            </label>`).join('')}</div>`
                        : (n.content ? `<p class="card-desc">${escapeHTML(n.content)}</p>` : '')}
                    <div class="badges">
                        <span class="badge badge-primary">#${escapeHTML(n.tag || 'ទូទៅ')}</span>
                    </div>
                    <div class="card-actions">
                        <button type="button" class="mini-btn" onclick="toggleNotePin('${n.id}')">${n.pinned ? 'ដោះខ្ទាស់' : 'ខ្ទាស់'}</button>
                        <button type="button" class="mini-btn" onclick="openNoteModal('${n.id}')">កែប្រែ</button>
                        <button type="button" class="mini-btn danger" onclick="moveToTrash('note','${n.id}')">លុប</button>
                    </div>
                </div>
            `).join('');
        }

        /* ==================== STATS MODAL ==================== */
        function openStatsModal() {
            const total = appData.tasks.length;
            const done = appData.tasks.filter(t => t.done).length;
            const pending = total - done;
            const overdue = appData.tasks.filter(t => {
                const d = getDueInfo(t.dueDate, t.dueTime, t.done);
                return d && d.overdue;
            }).length;
            const pct = total ? Math.round((done / total) * 100) : 0;
            const circ = 2 * Math.PI * 50;
            document.getElementById('stats-ring-circle').style.strokeDashoffset = (circ - (pct / 100) * circ).toFixed(2);
            document.getElementById('stats-ring-pct').textContent = `${pct}%`;
            document.getElementById('stat-tasks-pending').textContent = pending;
            document.getElementById('stat-tasks-overdue').textContent = overdue;
            document.getElementById('stat-notes-count').textContent = appData.notes.length;

            const tags = ['ការងារ', 'ផ្ទាល់ខ្លួន', 'បន្ទាន់', 'ទូទៅ'];
            document.getElementById('stats-tag-breakdown').innerHTML = tags.map(tag => {
                const cnt = appData.tasks.filter(t => t.tag === tag).length + appData.plans.filter(p => p.tag === tag).length + appData.notes.filter(n => n.tag === tag).length;
                return `<div class="settings-item" style="cursor:default;"><span>#${tag}</span><span class="badge badge-primary">${cnt}</span></div>`;
            }).join('');

            openModal('stats-modal');
        }

        /* ==================== SETTINGS, TRASH & PIN ==================== */
        function openSettingsModal() {
            document.getElementById('pin-status-badge').textContent = appData.pin ? 'បើក' : 'បិទ';
            document.getElementById('trash-count-badge').textContent = appData.trash.length;
            document.getElementById('notif-status-badge').textContent = appData.settings.notifications ? 'បើក' : 'បិទ';
            openModal('settings-modal');
        }

        function openTrashModal() {
            const list = document.getElementById('trash-list');
            if (!appData.trash.length) {
                list.innerHTML = `<div class="empty-state">បញ្ជីសំរាមទទេ</div>`;
            } else {
                list.innerHTML = appData.trash.map(t => `
                    <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                        <div style="min-width:0;">
                            <div class="card-title truncate" style="margin:0;">${escapeHTML(t.item.title || 'គ្មានចំណងជើង')}</div>
                            <span class="badge">${t.type === 'task' ? 'ការងារ' : t.type === 'plan' ? 'ផែនការ' : 'ចំណាំ'}</span>
                        </div>
                        <button type="button" class="mini-btn primary" onclick="restoreFromTrash('${t.trashId}')">ស្តារ</button>
                    </div>
                `).join('');
            }
            openModal('trash-modal');
        }

        function restoreFromTrash(trashId) {
            const entry = appData.trash.find(x => x.trashId === trashId);
            if (!entry) return;
            if (entry.type === 'task') appData.tasks.unshift(entry.item);
            else if (entry.type === 'plan') appData.plans.unshift(entry.item);
            else appData.notes.unshift(entry.item);
            appData.trash = appData.trash.filter(x => x.trashId !== trashId);
            saveData('បានស្តារឡើងវិញ ✓');
            openTrashModal();
            renderAll();
        }

        function emptyTrash() {
            appData.trash = [];
            saveData('បានលុបបញ្ជីសំរាមទាំងអស់');
            openTrashModal();
        }

        function openPinSetupModal() {
            document.getElementById('pin-setup-input').value = '';
            openModal('pin-setup-modal');
        }

        function savePin() {
            const val = document.getElementById('pin-setup-input').value.trim();
            if (!/^\d{4}$/.test(val)) {
                showToast('សូមបញ្ចូលលេខ ៤ ខ្ទង់ត្រឹមត្រូវ');
                return;
            }
            appData.pin = val;
            document.getElementById('quick-lock-btn').classList.remove('hidden');
            saveData('បានបើកលេខកូដ PIN ✓');
            closeModal('pin-setup-modal');
        }

        function disablePin() {
            appData.pin = '';
            document.getElementById('quick-lock-btn').classList.add('hidden');
            saveData('បានបិទលេខកូដ PIN');
            closeModal('pin-setup-modal');
        }

        function lockAppNow() {
            if (!appData.pin) return;
            pinBuffer = '';
            updatePinDots();
            document.getElementById('pin-error').textContent = '';
            document.getElementById('pin-lock-overlay').classList.remove('hidden');
        }

        function updatePinDots() {
            document.querySelectorAll('#pin-dots .pin-dot').forEach((d, i) => {
                d.classList.toggle('filled', i < pinBuffer.length);
            });
        }

        function enterPinDigit(d) {
            if (pinBuffer.length >= 4) return;
            pinBuffer += d;
            updatePinDots();
            if (pinBuffer.length === 4) {
                if (pinBuffer === appData.pin) {
                    document.getElementById('pin-lock-overlay').classList.add('hidden');
                } else {
                    document.getElementById('pin-error').textContent = 'លេខកូដមិនត្រឹមត្រូវ!';
                    setTimeout(() => { pinBuffer = ''; updatePinDots(); }, 300);
                }
            }
        }
        function clearPinInput() { pinBuffer = ''; updatePinDots(); }
        function backspacePin() { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); }

        /* ==================== NOTIFICATIONS & WEB AUDIO CHIME ==================== */
        function playChime() {
            try {
                const ctx = new (window.AudioContext || window.webkitAudioContext)();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(587.33, ctx.currentTime);
                osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
                gain.gain.setValueAtTime(0.18, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.55);
            } catch (e) {}
        }

        function toggleNotifications() {
            appData.settings.notifications = !appData.settings.notifications;
            if (appData.settings.notifications && 'Notification' in window && Notification.permission === 'default') {
                Notification.requestPermission();
            }
            saveData(appData.settings.notifications ? 'បានបើកការជូនដំណឹង ✓' : 'បានបិទការជូនដំណឹង');
            document.getElementById('notif-status-badge').textContent = appData.settings.notifications ? 'បើក' : 'បិទ';
        }

        function checkDueReminders() {
            if (!appData.settings.notifications) return;
            const now = new Date();
            const todayStr = now.toISOString().slice(0, 10);
            const hm = now.toTimeString().slice(0, 5);
            appData.tasks.forEach(t => {
                if (t.done || !t.dueDate || !t.dueTime) return;
                const key = `${t.id}_${t.dueDate}_${t.dueTime}`;
                if (t.dueDate === todayStr && t.dueTime === hm && !notifiedIds.has(key)) {
                    notifiedIds.add(key);
                    playChime();
                    showToast(`ដល់ម៉ោងការងារ៖ ${t.title}`);
                    if ('Notification' in window && Notification.permission === 'granted') {
                        new Notification('ការងារដល់ម៉ោងកំណត់', { body: t.title });
                    }
                }
            });
        }

        /* ==================== EXPORT / IMPORT ==================== */
        function exportJSON() {
            const blob = new Blob([JSON.stringify(appData, null, 2)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `khmer-notes-backup-${new Date().toISOString().slice(0,10)}.json`;
            a.click();
            showToast('បានទាញយក JSON ✓');
        }

        function importJSON(e) {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const parsed = JSON.parse(reader.result);
                    appData.tasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
                    appData.plans = Array.isArray(parsed.plans) ? parsed.plans : [];
                    appData.notes = Array.isArray(parsed.notes) ? parsed.notes : [];
                    appData.trash = Array.isArray(parsed.trash) ? parsed.trash : [];
                    saveData('បាននាំចូលទិន្នន័យជោគជ័យ ✓');
                    renderAll();
                } catch (err) {
                    showToast('ឯកសារ JSON មិនត្រឹមត្រូវ');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        }

        function exportCSV() {
            const rows = [['ប្រភេទ', 'ចំណងជើង', 'Tag', 'ស្ថានភាព', 'ថ្ងៃកំណត់']];
            appData.tasks.forEach(t => rows.push(['ការងារ', t.title, t.tag || '', t.done ? 'រួចរាល់' : 'មិនទាន់ធ្វើ', t.dueDate || '']));
            appData.plans.forEach(p => rows.push(['ផែនការ', p.title, p.tag || '', 'ផែនការ', p.date || '']));
            appData.notes.forEach(n => rows.push(['ចំណាំ', n.title, n.tag || '', n.mode || 'text', '']));
            const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `khmer-notes-${new Date().toISOString().slice(0,10)}.csv`;
            a.click();
            showToast('បានទាញយក Excel (.csv) ✓');
        }

        function renderAll() {
            renderTasks();
            renderPlans();
            renderNotes();
            if (appData.pin) document.getElementById('quick-lock-btn').classList.remove('hidden');
        }

        // Boot App
        applyTheme();
        renderAll();
        if (appData.pin) lockAppNow();
        setInterval(checkDueReminders, 30000);