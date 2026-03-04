/**
 * app.js
 * Handles UI interactions, DOM manipulation, and connecting with Store.
 */

document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const screens = {
        login: document.getElementById('login-screen'),
        dashboard: document.getElementById('dashboard-screen')
    };

    // Login UI
    const passwordInput = document.getElementById('master-password');
    const loginBtn = document.getElementById('login-btn');
    const initBtn = document.getElementById('init-btn');
    const togglePasswordBtn = document.getElementById('toggle-password-btn');

    // Dashboard UI
    const folderList = document.getElementById('folder-list');
    const linkList = document.getElementById('link-list');
    const emptyState = document.getElementById('empty-state');
    const currentFolderTitle = document.getElementById('current-folder-title');

    // Link Modal UI elements
    const fetchPreviewBtn = document.getElementById('fetch-preview-btn');
    const previewImageContainer = document.getElementById('preview-image-container');
    const previewImage = document.getElementById('preview-image-preview');
    const removePreviewBtn = document.getElementById('remove-preview-btn');
    const thumbnailInput = document.getElementById('link-thumbnail-input');

    // Modals
    const modalOverlay = document.getElementById('modal-overlay');
    const modals = {
        folder: document.getElementById('folder-modal'),
        link: document.getElementById('link-modal'),
        settings: document.getElementById('settings-modal'),
        confirm: document.getElementById('confirm-modal')
    };

    // State
    let currentFolderId = 'all'; // 'all' means show all links
    let editingFolderId = null;
    let editingLinkId = null;
    let confirmActionCallback = null;

    // Initialize View
    initApp();

    async function initApp() {
        // 1. Session 자동 복구 시도
        const sessionRestored = await window.store.restoreSession();
        if (sessionRestored) {
            switchScreen('dashboard');
            renderFolders();
            renderLinks();
            setupActivityTracker(); // 세션 연장 트래커 시작
            return;
        }

        // 2. 복구 실패 시 기본 로그인/초기화 화면
        if (window.store.hasData()) {
            loginBtn.style.display = 'block';
            initBtn.style.display = 'none';
        } else {
            loginBtn.style.display = 'none';
            initBtn.style.display = 'block';
            passwordInput.placeholder = "새 백업용 비밀번호 생성";
        }
    }

    // --- Session & Activity Tracking ---
    function setupActivityTracker() {
        // 사용자 활동 감지 시 세션 타임아웃 연장
        const extend = () => {
            if (window.store.masterKey) {
                window.store.extendSession();
            }
        };

        // 스로틀링(Throttling)을 적용하여 너무 잦은 쓰기 방지 (5초에 한 번만 연장)
        let timeout;
        const throttledExtend = () => {
            if (timeout) return;
            timeout = setTimeout(() => {
                extend();
                timeout = null;
            }, 5000);
        };

        document.addEventListener('mousemove', throttledExtend);
        document.addEventListener('keydown', throttledExtend);
        document.addEventListener('click', throttledExtend);
    }

    // --- Authentication ---

    async function handleLogin() {
        const pw = passwordInput.value;
        if (!pw) return showToast('비밀번호를 입력하세요.');

        try {
            const success = await window.store.unlock(pw);
            if (success) {
                switchScreen('dashboard');
                renderFolders();
                renderLinks();
                setupActivityTracker(); // 로그인/초기화 성공 시 활동 감지기 실행
                passwordInput.value = '';
                showToast('잠금이 해제되었습니다.');
            } else {
                showToast('비밀번호가 잘못되었습니다.');
                passwordInput.value = '';
            }
        } catch (e) {
            showToast('데이터 접근 중 오류가 발생했습니다.');
        }
    }

    loginBtn.addEventListener('click', handleLogin);
    initBtn.addEventListener('click', handleLogin);
    passwordInput.addEventListener('keyup', (e) => {
        if (e.key === 'Enter') handleLogin();
    });

    togglePasswordBtn.addEventListener('click', () => {
        const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
        passwordInput.setAttribute('type', type);
        togglePasswordBtn.innerHTML = type === 'password'
            ? '<i class="fa-solid fa-eye"></i>'
            : '<i class="fa-solid fa-eye-slash"></i>';
    });

    document.getElementById('lock-app-btn').addEventListener('click', () => {
        window.store.lock(); // 세션스토리지 + 메모리 파기
        window.location.reload(); // UI 초기화를 위해 새로고침 동작
    });

    // --- UI Helpers ---

    function switchScreen(screenName) {
        Object.values(screens).forEach(s => s.classList.remove('active'));
        screens[screenName].classList.add('active');
    }

    function showToast(message) {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 3000);
    }

    // --- Modal Management ---

    function openModal(modalName) {
        modalOverlay.classList.remove('hidden');
        modals[modalName].classList.remove('hidden');
    }

    function closeModal() {
        modalOverlay.classList.add('hidden');
        Object.values(modals).forEach(m => m.classList.add('hidden'));
    }

    document.querySelectorAll('.close-modal-btn').forEach(btn => {
        btn.addEventListener('click', closeModal);
    });

    function askConfirm(title, message, callback) {
        document.getElementById('confirm-title').textContent = title;
        document.getElementById('confirm-msg').textContent = message;
        confirmActionCallback = callback;
        openModal('confirm');
    }

    document.getElementById('confirm-action-btn').addEventListener('click', () => {
        if (confirmActionCallback) confirmActionCallback();
        closeModal();
    });

    // --- Folder Management ---

    function renderFolders() {
        folderList.innerHTML = '';

        // Add "All Links" option
        const allItem = document.createElement('li');
        allItem.className = `folder-item ${currentFolderId === 'all' ? 'active' : ''}`;
        allItem.innerHTML = `<span><i class="fa-solid fa-layer-group"></i> 모든 링크</span>`;
        allItem.onclick = () => selectFolder('all', '모든 링크');
        folderList.appendChild(allItem);

        const folders = window.store.getFolders();
        folders.forEach(folder => {
            const li = document.createElement('li');
            li.className = `folder-item ${currentFolderId === folder.id ? 'active' : ''}`;

            const nameSpan = document.createElement('span');
            nameSpan.innerHTML = `<i class="fa-regular fa-folder"></i> ${escapeHTML(folder.name)}`;

            li.appendChild(nameSpan);

            // Actions
            const actions = document.createElement('div');
            actions.className = 'folder-actions';

            if (folder.id !== 'default') {
                const editBtn = document.createElement('button');
                editBtn.className = 'icon-btn';
                editBtn.innerHTML = '<i class="fa-solid fa-pen"></i>';
                editBtn.onclick = (e) => { e.stopPropagation(); openFolderModal(folder.id, folder.name); };

                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'icon-btn';
                deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
                deleteBtn.onclick = (e) => {
                    e.stopPropagation();
                    askConfirm('폴더 삭제', `'${folder.name}' 폴더를 삭제합니까? 안의 링크는 기본 폴더로 이동됩니다.`, () => {
                        window.store.deleteFolder(folder.id);
                        if (currentFolderId === folder.id) selectFolder('all', '모든 링크');
                        else renderFolders();
                    });
                };

                actions.appendChild(editBtn);
                actions.appendChild(deleteBtn);
            }
            li.appendChild(actions);

            li.onclick = () => selectFolder(folder.id, folder.name);
            folderList.appendChild(li);
        });

        // Update Link Modal Datalist
        updateFolderSelect();
    }

    function selectFolder(id, name) {
        currentFolderId = id;
        currentFolderTitle.textContent = name;
        renderFolders(); // Update active state
        renderLinks();
    }

    document.getElementById('add-folder-btn').addEventListener('click', () => openFolderModal());

    function openFolderModal(id = null, name = '') {
        editingFolderId = id;
        document.getElementById('folder-modal-title').textContent = id ? '폴더 수정' : '새 폴더';
        document.getElementById('folder-name-input').value = name;
        openModal('folder');
        setTimeout(() => document.getElementById('folder-name-input').focus(), 100);
    }

    document.getElementById('save-folder-btn').addEventListener('click', () => {
        const name = document.getElementById('folder-name-input').value.trim();
        if (!name) return showToast('폴더 이름을 입력하세요.');

        if (editingFolderId) {
            window.store.editFolder(editingFolderId, name);
            showToast('폴더 수정됨');
            if (currentFolderId === editingFolderId) currentFolderTitle.textContent = name;
        } else {
            window.store.addFolder(name);
            showToast('새 폴더 생성됨');
        }

        closeModal();
        renderFolders();
    });

    // --- Link Management ---

    function renderLinks() {
        linkList.innerHTML = '';
        const links = window.store.getLinks(currentFolderId === 'all' ? null : currentFolderId);

        if (links.length === 0) {
            linkList.classList.add('hidden');
            emptyState.classList.remove('hidden');
            return;
        }

        linkList.classList.remove('hidden');
        emptyState.classList.add('hidden');

        links.forEach(link => {
            const card = document.createElement('div');
            card.className = 'link-card';

            const date = new Date(link.createdAt).toLocaleDateString();
            const folderName = window.store.getFolders().find(f => f.id === link.folderId)?.name || '기본 폴더';

            let thumbnailHtml = '';
            if (link.thumbnail) {
                thumbnailHtml = `<div class="link-thumbnail" style="height: 140px; margin: -1.25rem -1.25rem 1rem -1.25rem; border-radius: var(--border-radius-md) var(--border-radius-md) 0 0; overflow: hidden; background: #000;">
                                    <img src="${escapeHTML(link.thumbnail)}" style="width: 100%; height: 100%; object-fit: cover; opacity: 0.8; transition: opacity 0.2s ease;">
                                 </div>`;
            }

            card.innerHTML = `
                ${thumbnailHtml}
                <div class="link-card-header">
                    <div class="link-title" title="${escapeHTML(link.title)}">${escapeHTML(link.title)}</div>
                    <div class="link-card-actions">
                        <button class="icon-btn edit-link-btn" title="수정"><i class="fa-solid fa-pen"></i></button>
                        <button class="icon-btn copy-link-btn" title="주소 복사"><i class="fa-solid fa-copy"></i></button>
                        <button class="icon-btn delete-link-btn" title="삭제"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="link-desc">${escapeHTML(link.desc) || '<span style="opacity:0.5; font-style:italic">설명 없음</span>'}</div>
                <a href="${escapeHTML(link.url)}" target="_blank" class="link-url">${escapeHTML(link.url)}</a>
                <div class="link-meta">
                    <span><i class="fa-regular fa-folder"></i> ${escapeHTML(folderName)}</span>
                    <span>${date}</span>
                </div>
            `;

            // Event Listeners for buttons inside card
            card.querySelector('.edit-link-btn').onclick = () => openLinkModal(link);
            card.querySelector('.copy-link-btn').onclick = () => {
                navigator.clipboard.writeText(link.url);
                showToast('URL이 클립보드에 복사되었습니다.');
            };
            card.querySelector('.delete-link-btn').onclick = () => {
                askConfirm('링크 삭제', '이 링크를 삭제하시겠습니까?', () => {
                    window.store.deleteLink(link.id);
                    renderLinks();
                });
            };

            linkList.appendChild(card);
        });
    }

    document.getElementById('add-link-btn').addEventListener('click', () => openLinkModal());

    function openLinkModal(link = null) {
        document.getElementById('link-modal-title').textContent = link ? '링크 수정' : '새 링크 추가';
        editingLinkId = link ? link.id : null;

        document.getElementById('link-url-input').value = link ? link.url : '';
        document.getElementById('link-title-input').value = link ? link.title : '';
        document.getElementById('link-desc-input').value = link ? link.desc : '';

        // Handle Thumbnail
        if (link && link.thumbnail) {
            setPreviewImage(link.thumbnail);
        } else {
            clearPreviewImage();
        }

        const folderSelect = document.getElementById('link-folder-select');
        folderSelect.value = link ? link.folderId : (currentFolderId === 'all' ? 'default' : currentFolderId);

        openModal('link');
        setTimeout(() => document.getElementById('link-url-input').focus(), 100);
    }

    // --- Preview Fetching Logic ---
    fetchPreviewBtn.addEventListener('click', async () => {
        const urlInput = document.getElementById('link-url-input');
        let url = urlInput.value.trim();
        if (!url) return showToast('URL을 먼저 입력해주세요.');
        if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

        // Visual feedback
        const originalIcon = fetchPreviewBtn.innerHTML;
        fetchPreviewBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
        fetchPreviewBtn.disabled = true;

        try {
            const res = await fetch(`https://api.microlink.io?url=${encodeURIComponent(url)}`);
            const data = await res.json();

            if (data.status === 'success' && data.data) {
                const titleInput = document.getElementById('link-title-input');
                const descInput = document.getElementById('link-desc-input');

                if (data.data.title && !titleInput.value) titleInput.value = data.data.title;
                if (data.data.description && !descInput.value) descInput.value = data.data.description;

                if (data.data.image && data.data.image.url) {
                    setPreviewImage(data.data.image.url);
                } else if (data.data.logo && data.data.logo.url) {
                    setPreviewImage(data.data.logo.url);
                } else {
                    showToast('이미지를 찾을 수 없습니다.');
                }
            } else {
                showToast('정보를 가져오는데 실패했습니다.');
            }
        } catch (e) {
            console.error(e);
            showToast('API 요청 중 오류가 발생했습니다.');
        } finally {
            fetchPreviewBtn.innerHTML = originalIcon;
            fetchPreviewBtn.disabled = false;
        }
    });

    function setPreviewImage(url) {
        previewImage.src = url;
        thumbnailInput.value = url;
        previewImageContainer.classList.remove('hidden');
    }

    function clearPreviewImage() {
        previewImage.src = '';
        thumbnailInput.value = '';
        previewImageContainer.classList.add('hidden');
    }

    removePreviewBtn.addEventListener('click', clearPreviewImage);

    document.getElementById('save-link-btn').addEventListener('click', () => {
        const url = document.getElementById('link-url-input').value.trim();
        const title = document.getElementById('link-title-input').value.trim();
        const desc = document.getElementById('link-desc-input').value.trim();
        const folderId = document.getElementById('link-folder-select').value;
        const thumbnail = thumbnailInput.value || null;

        if (!url) return showToast('URL을 입력해주세요.');

        // Simple URL prepend protocol if missing
        let validUrl = url;
        if (!/^https?:\/\//i.test(url)) {
            validUrl = 'https://' + url;
        }

        if (editingLinkId) {
            window.store.editLink(editingLinkId, validUrl, title || url, desc, folderId, thumbnail);
            showToast('링크가 수정되었습니다.');
        } else {
            window.store.addLink(validUrl, title || url, desc, folderId, thumbnail);
            showToast('새 링크가 추가되었습니다.');
        }

        closeModal();
        renderLinks();
    });

    function updateFolderSelect() {
        const select = document.getElementById('link-folder-select');
        select.innerHTML = '';
        window.store.getFolders().forEach(f => {
            const opt = document.createElement('option');
            opt.value = f.id;
            opt.textContent = f.name;
            select.appendChild(opt);
        });
    }

    // --- Settings & Backup ---
    document.getElementById('settings-btn').addEventListener('click', () => openModal('settings'));

    document.getElementById('export-data-btn').addEventListener('click', () => {
        const data = window.store.exportData();
        if (!data) return showToast('내보낼 데이터가 없습니다.');

        const blob = new Blob([data], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const dateStr = new Date().toISOString().split('T')[0];
        a.href = url;
        a.download = `slm_backup_${dateStr}.slm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('백업 파일이 다운로드되었습니다.');
    });

    document.getElementById('import-data-input').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            const success = await window.store.importData(event.target.result);
            if (success) {
                showToast('데이터 복원이 완료되었습니다.');
                renderFolders();
                renderLinks();
                closeModal();
            } else {
                showToast('파일을 복원할 수 없습니다. 형식이 잘못되었거나 비밀번호가 다릅니다.');
            }
        };
        reader.readAsText(file);
        e.target.value = ''; // Reset input
    });

    document.getElementById('change-pw-btn').addEventListener('click', () => {
        const newPw = document.getElementById('new-password-input').value;
        if (newPw.length < 4) {
            return showToast('비밀번호는 4자리 이상이어야 합니다.');
        }

        if (window.store.changePassword(newPw)) {
            showToast('비밀번호가 성공적으로 변경되었습니다.');
            document.getElementById('new-password-input').value = '';
        } else {
            showToast('비밀번호 변경 실패.');
        }
    });

    // Utilities
    function escapeHTML(str) {
        if (!str) return '';
        return str.replace(/[&<>'"]/g,
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag])
        );
    }
});
