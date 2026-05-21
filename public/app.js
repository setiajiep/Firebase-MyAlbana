// Modern Frontend JS logic for WaApi Multi-Device Dashboard
document.addEventListener('DOMContentLoaded', () => {
    // 1. Tab Switching System & Accordion
    const navItems = document.querySelectorAll('.nav-item');
    const tabPanes = document.querySelectorAll('.tab-pane');
    const pageTitle = document.getElementById('page-title');

    // Mobile Sidebar Drawer Elements
    const sidebar = document.getElementById('app-sidebar');
    const sidebarOverlay = document.getElementById('sidebar-overlay');
    const btnSidebarToggle = document.getElementById('btn-sidebar-toggle');
    const btnSidebarClose = document.getElementById('btn-sidebar-close');

    const closeSidebar = () => {
        if (sidebar) sidebar.classList.remove('open');
        if (sidebarOverlay) sidebarOverlay.classList.remove('active');
    };

    if (btnSidebarToggle && sidebar && sidebarOverlay) {
        btnSidebarToggle.addEventListener('click', () => {
            sidebar.classList.add('open');
            sidebarOverlay.classList.add('active');
        });
    }

    if (btnSidebarClose) {
        btnSidebarClose.addEventListener('click', closeSidebar);
    }

    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', closeSidebar);
    }

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            if (item.classList.contains('accordion-toggle')) {
                e.preventDefault();
                e.stopPropagation();
                const accordion = item.parentElement;
                accordion.classList.toggle('open');
                return;
            }
            
            const targetTab = item.getAttribute('data-tab');
            if (!targetTab) return;
            
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
            
            tabPanes.forEach(pane => pane.classList.remove('active'));
            const activePane = document.getElementById(`tab-${targetTab}`);
            if (activePane) {
                activePane.classList.add('active');
            }
            
            const tabName = item.querySelector('span').textContent;
            pageTitle.textContent = tabName;
            
            // Trigger load actions
            if (targetTab === 'contact' || targetTab === 'group') {
                loadPhonebookData();
            } else if (targetTab === 'wa-group') {
                populateWaGroupDevices();
            }

            // Auto-close sidebar on mobile after clicking item
            closeSidebar();
        });
    });

    // 2. DOM Elements
    const badgeStatus = document.getElementById('status-badge');
    const textStatus = document.getElementById('status-text');
    
    // Dashboard Stats
    const statDevicesCount = document.getElementById('stat-devices-count');
    const statConnectStatus = document.getElementById('stat-connect-status');
    const statMessagesCount = document.getElementById('stat-messages-count');
    
    // Overview Cards
    const cfgPort = document.getElementById('cfg-port');
    const cfgAuth = document.getElementById('cfg-auth');
    const cfgWebhook = document.getElementById('cfg-webhook');
    const cfgOnline = document.getElementById('cfg-online');
    
    // Devices Table & QR wrapper
    const devicesTableBody = document.getElementById('devices-table-body');
    const stateQrWrapper = document.getElementById('state-qr-wrapper');
    const qrImg = document.getElementById('qr-img');
    const qrDeviceTitle = document.getElementById('qr-device-title');
    const btnAddDevice = document.getElementById('btn-add-device');
    
    // Send Message Elements
    const formSend = document.getElementById('form-send-message');
    const inputTo = document.getElementById('input-to');
    const inputMessage = document.getElementById('input-message');
    const btnSubmit = document.getElementById('btn-submit');
    const sendResult = document.getElementById('send-result');
    
    // Config Modal Elements
    const modalConfig = document.getElementById('modal-config');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const btnCancelModal = document.getElementById('btn-cancel-modal');
    const formUpdateConfig = document.getElementById('form-update-config');
    const inputConfigDeviceId = document.getElementById('input-config-device-id');
    const inputConfigName = document.getElementById('input-config-name');
    const inputWebhook = document.getElementById('input-webhook');
    const inputToken = document.getElementById('input-token');
    const btnSaveConfig = document.getElementById('btn-save-config');
    const configResult = document.getElementById('config-result');

    // Add Device Modal Elements
    const modalAddDevice = document.getElementById('modal-add-device');
    const btnCloseAddModal = document.getElementById('btn-close-add-modal');
    const btnCancelAddModal = document.getElementById('btn-cancel-add-modal');
    const formAddDevice = document.getElementById('form-add-device');
    const inputDeviceName = document.getElementById('input-device-name');
    const btnSubmitAddDevice = document.getElementById('btn-submit-add-device');
    const addDeviceResult = document.getElementById('add-device-result');

    // Settings Modal Elements
    const modalSettings = document.getElementById('modal-settings');
    const btnSettingsToggle = document.getElementById('btn-settings-toggle');
    const btnCloseSettingsModal = document.getElementById('btn-close-settings-modal');
    const btnCancelSettingsModal = document.getElementById('btn-cancel-settings-modal');
    const formSettings = document.getElementById('form-settings');
    const inputApiUrl = document.getElementById('input-api-url');
    const btnSaveSettings = document.getElementById('btn-save-settings');

    // State Variables
    let devices = [];
    let selectedDeviceId = null;

    // API Host configuration logic
    let apiHost = localStorage.getItem('wa_api_host');
    if (!apiHost) {
        // Default fallback: if running locally, use current window.location.origin.
        // Otherwise, default to the production Cloudflare Tunnel URL.
        const isLocal = window.location.hostname === 'localhost' || 
                        window.location.hostname === '127.0.0.1' || 
                        window.location.port !== '';
        apiHost = isLocal ? window.location.origin : 'https://waapi.hsblink.web.id';
        localStorage.setItem('wa_api_host', apiHost);
    }
    // Normalize (strip trailing slash)
    apiHost = apiHost.trim().replace(/\/+$/, '');

    // Helper to build absolute API URLs safely
    function getApiUrl(path) {
        const cleanPath = path.startsWith('/') ? path : '/' + path;
        return apiHost + cleanPath;
    }

    async function syncProfile() {
        const token = localStorage.getItem('waapi_session_token');
        if (!token) return;

        try {
            const res = await fetch('/api/profile', {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (res.status === 401) {
                // Session expired or invalid
                localStorage.removeItem('waapi_session_token');
                localStorage.removeItem('waapi_user_email');
                window.location.replace('login.html');
                return;
            }

            if (res.ok) {
                const data = await res.json();
                
                // Update display email
                const userDisplayEmail = document.getElementById('user-display-email');
                const userAvatarInitial = document.getElementById('user-avatar-initial');
                if (userDisplayEmail && data.email) {
                    userDisplayEmail.textContent = data.email;
                    localStorage.setItem('waapi_user_email', data.email);
                    if (userAvatarInitial) {
                        userAvatarInitial.textContent = data.email[0].toUpperCase();
                    }
                }

                // Sync apiHost
                if (data.api_host) {
                    if (localStorage.getItem('wa_api_host') !== data.api_host) {
                        localStorage.setItem('wa_api_host', data.api_host);
                        apiHost = data.api_host.trim().replace(/\/+$/, '');
                        // Reload config and SSE to use the new host
                        loadConfig();
                        connectSSE();
                    }
                } else {
                    // Database doesn't have api_host yet, push current local one to database
                    await updateApiHostOnServer(localStorage.getItem('wa_api_host') || apiHost);
                }
            }
        } catch (err) {
            console.error('Failed to sync profile:', err);
        }
    }

    async function updateApiHostOnServer(newUrl) {
        const token = localStorage.getItem('waapi_session_token');
        if (!token) return;
        try {
            await fetch('/api/profile', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ api_host: newUrl })
            });
        } catch (err) {
            console.error('Failed to update API host on server:', err);
        }
    }

    let eventSource = null;
    
    // Phonebook State Variables
    let pbGroups = [];
    let pbContacts = [];

    // Helper: Build authorization headers using the first available device API Key (if any exist)
    function getAdminHeader() {
        const headers = { 'Content-Type': 'application/json' };
        const devWithToken = devices.find(d => d.apiKey);
        if (devWithToken && devWithToken.apiKey) {
            headers['Authorization'] = `Bearer ${devWithToken.apiKey}`;
        }
        return headers;
    }

    // Load Configuration & Status from server
    async function loadConfig() {
        try {
            const res = await fetch(getApiUrl('/api/status'));
            const data = await res.json();
            
            devices = data.devices || [];
            
            // Render devices table
            renderDevicesTable();
            
            // Update Overview statistics card
            updateOverviewCard(data.publicUrl);
            
            // Update Global Header badge
            updateGlobalStatusHeader();
            
            // Populate WA Group device selection
            populateWaGroupDevices();

            // Update gateway connection status card to success
            const cfgStatusText = document.getElementById('cfg-status-text');
            const cfgStatusIndicator = document.getElementById('cfg-status-indicator');
            const statusIconContainer = document.getElementById('status-icon-container');
            const statusCardIcon = document.getElementById('status-card-icon');
            
            if (cfgStatusText) cfgStatusText.textContent = 'Connected';
            if (cfgStatusIndicator) {
                cfgStatusIndicator.className = 'status-indicator stat-connected';
            }
            if (statusIconContainer) {
                statusIconContainer.style.background = 'rgba(16, 185, 129, 0.1)';
            }
            if (statusCardIcon) {
                statusCardIcon.className = 'fa-solid fa-circle-check text-success';
            }
        } catch (err) {
            console.error('Failed to load gateway config:', err);
            
            // Update global badge to Offline
            badgeStatus.className = 'badge badge-disconnected';
            textStatus.textContent = 'Offline';
            
            // Reset stats count
            if (statDevicesCount) statDevicesCount.textContent = '0';
            if (statConnectStatus) {
                statConnectStatus.textContent = 'Offline';
                statConnectStatus.className = 'text-danger';
            }
            
            // Render empty devices table
            devices = [];
            renderDevicesTable();
            
            // Update gateway connection status card to offline
            const cfgStatusText = document.getElementById('cfg-status-text');
            const cfgStatusIndicator = document.getElementById('cfg-status-indicator');
            const statusIconContainer = document.getElementById('status-icon-container');
            const statusCardIcon = document.getElementById('status-card-icon');
            
            if (cfgStatusText) cfgStatusText.textContent = 'Offline (Check PC Engine/Tunnel)';
            if (cfgStatusIndicator) {
                cfgStatusIndicator.className = 'status-indicator stat-disconnected';
            }
            if (statusIconContainer) {
                statusIconContainer.style.background = 'rgba(239, 68, 68, 0.1)';
            }
            if (statusCardIcon) {
                statusCardIcon.className = 'fa-solid fa-circle-exclamation text-danger';
            }
        }
    }

    // Update Overview Cards Info
    function updateOverviewCard(publicUrl) {
        try {
            const urlObj = new URL(apiHost);
            if (cfgPort) cfgPort.textContent = `:${urlObj.port || (urlObj.protocol === 'https:' ? '443' : '80')}`;
        } catch (e) {
            if (cfgPort) cfgPort.textContent = `:${window.location.port || '3000'}`;
        }
        
        const hasKeys = devices.some(d => d.apiKey);
        if (cfgAuth) cfgAuth.textContent = hasKeys ? 'Protected (Multi-device)' : 'Public (No Key)';
        
        const hasWebhooks = devices.some(d => d.webhookUrl);
        if (cfgWebhook) cfgWebhook.textContent = hasWebhooks ? 'Multi-device Configured' : 'Disabled';
        
        // Show current API Gateway URL configured
        if (cfgOnline) {
            cfgOnline.innerHTML = `<a href="${apiHost}" target="_blank" class="text-gradient">${apiHost}</a>`;
            cfgOnline.title = apiHost;
        }
        
        // Sum total message count
        const totalMessages = devices.reduce((sum, d) => sum + (d.totalMessagesSent || 0), 0);
        statMessagesCount.textContent = totalMessages;
        
        // Update code integration documentation
        updateCodeSnippet();
    }

    // Update Global connection indicator in header
    function updateGlobalStatusHeader() {
        badgeStatus.className = 'badge';
        if (devices.length === 0) {
            badgeStatus.classList.add('badge-disconnected');
            textStatus.textContent = 'No Devices';
            return;
        }

        const connectedCount = devices.filter(d => d.status === 'CONNECTED').length;
        if (connectedCount === devices.length) {
            badgeStatus.classList.add('badge-connected');
            textStatus.textContent = 'All Connected';
        } else if (connectedCount > 0) {
            badgeStatus.classList.add('badge-connecting');
            textStatus.textContent = `${connectedCount}/${devices.length} Online`;
        } else {
            badgeStatus.classList.add('badge-disconnected');
            textStatus.textContent = 'Disconnected';
        }
    }

    // Render device tables dynamically
    function renderDevicesTable() {
        if (devices.length === 0) {
            devicesTableBody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; padding: 40px; color: var(--text-muted);">
                        <i class="fa-solid fa-mobile-screen-button" style="font-size: 2.2rem; margin-bottom: 12px; display: block; opacity: 0.3;"></i>
                        No devices registered. Click "Add Device" to get started!
                    </td>
                </tr>
            `;
            statDevicesCount.textContent = '0';
            statConnectStatus.textContent = 'Disconnected';
            statConnectStatus.className = 'text-danger';
            return;
        }

        statDevicesCount.textContent = devices.length;
        const connectedCount = devices.filter(d => d.status === 'CONNECTED').length;
        statConnectStatus.textContent = `${connectedCount} / ${devices.length} Connected`;
        statConnectStatus.className = connectedCount > 0 ? 'text-success' : 'text-danger';

        devicesTableBody.innerHTML = '';
        
        devices.forEach(dev => {
            const tr = document.createElement('tr');
            
            // 1. Profile / Phone
            const tdProfile = document.createElement('td');
            const phoneVal = dev.phoneNumber ? `+${dev.phoneNumber}` : '-';
            const statusClass = dev.status === 'CONNECTED' ? 'text-success' : 'text-muted';
            tdProfile.innerHTML = `
                <div class="device-profile">
                    <i class="fa-brands fa-whatsapp profile-icon ${statusClass}"></i>
                    <div class="profile-meta">
                        <span class="profile-number">${phoneVal}</span>
                        <span class="profile-name">${dev.name || 'WhatsApp Session'}</span>
                    </div>
                </div>
            `;
            tr.appendChild(tdProfile);
            
            // 2. Webhook Badge
            const tdWebhook = document.createElement('td');
            if (dev.webhookUrl) {
                tdWebhook.innerHTML = `<span class="table-badge-url" title="${dev.webhookUrl}">${dev.webhookUrl}</span>`;
            } else {
                tdWebhook.innerHTML = `<span class="table-badge-url text-muted" title="No webhook URL set">Disabled</span>`;
            }
            tr.appendChild(tdWebhook);
            
            // 3. Security Token
            const tdToken = document.createElement('td');
            if (dev.apiKey) {
                const masked = '••••' + dev.apiKey.slice(-4);
                tdToken.innerHTML = `<code class="token-code" title="Click to copy full token">${masked} <i class="fa-solid fa-copy" style="font-size: 0.7rem; margin-left: 4px; opacity: 0.6;"></i></code>`;
                const codeEl = tdToken.querySelector('.token-code');
                codeEl.addEventListener('click', () => {
                    navigator.clipboard.writeText(dev.apiKey).then(() => {
                        const originalHtml = codeEl.innerHTML;
                        codeEl.innerHTML = `Copied! <i class="fa-solid fa-check text-success" style="font-size: 0.75rem;"></i>`;
                        codeEl.style.color = 'var(--success)';
                        setTimeout(() => {
                            codeEl.innerHTML = originalHtml;
                            codeEl.style.color = '';
                        }, 1500);
                    });
                });
            } else {
                tdToken.innerHTML = `<code class="token-code text-muted" title="Publicly accessible endpoint">Public (No Key)</code>`;
            }
            tr.appendChild(tdToken);
            
            // 4. Status Badge
            const tdStatus = document.createElement('td');
            let badgeClass = 'stat-disconnected';
            let labelText = dev.status || 'DISCONNECTED';
            if (dev.status === 'CONNECTED') {
                badgeClass = 'stat-connected';
            } else if (dev.status === 'QR_CODE') {
                badgeClass = 'stat-connecting';
                labelText = 'Scan QR';
            } else if (dev.status === 'CONNECTING') {
                badgeClass = 'stat-connecting';
            }
            tdStatus.innerHTML = `
                <span class="status-indicator ${badgeClass}">
                    <span class="status-dot"></span>
                    <span>${labelText}</span>
                </span>
            `;
            tr.appendChild(tdStatus);
            
            // 5. Actions Button Group
            const tdActions = document.createElement('td');
            const btnGroup = document.createElement('div');
            btnGroup.className = 'action-buttons';
            
            // Reconnect / Show QR Code button
            const showQrBtn = document.createElement('button');
            showQrBtn.className = 'btn btn-warning btn-icon-only';
            showQrBtn.title = dev.status === 'QR_CODE' ? 'Scan QR' : 'Show QR / Reconnect';
            showQrBtn.innerHTML = `<i class="fa-solid fa-qrcode"></i>`;
            showQrBtn.addEventListener('click', () => {
                selectedDeviceId = dev.id;
                showQrForDevice(dev);
            });
            btnGroup.appendChild(showQrBtn);
            
            // Logout session button (if connected)
            if (dev.status === 'CONNECTED') {
                const logoutBtn = document.createElement('button');
                logoutBtn.className = 'btn btn-danger btn-icon-only';
                logoutBtn.title = 'Disconnect / Logout';
                logoutBtn.innerHTML = `<i class="fa-solid fa-power-off"></i>`;
                logoutBtn.addEventListener('click', () => logoutDevice(dev.id));
                btnGroup.appendChild(logoutBtn);
            }
            
            // Edit configuration
            const editBtn = document.createElement('button');
            editBtn.className = 'btn btn-primary btn-icon-only';
            editBtn.title = 'Edit Config';
            editBtn.innerHTML = `<i class="fa-solid fa-pen-to-square"></i>`;
            editBtn.addEventListener('click', () => openEditConfig(dev));
            btnGroup.appendChild(editBtn);
            
            // Copy Token to clipboard
            const copyBtn = document.createElement('button');
            copyBtn.className = 'btn btn-secondary btn-icon-only';
            copyBtn.title = 'Copy Security Token';
            copyBtn.innerHTML = `<i class="fa-solid fa-copy"></i>`;
            copyBtn.addEventListener('click', () => {
                if (!dev.apiKey) {
                    alert('No security token is set for this device.');
                    return;
                }
                navigator.clipboard.writeText(dev.apiKey).then(() => {
                    copyBtn.innerHTML = '<i class="fa-solid fa-check text-success"></i>';
                    setTimeout(() => { copyBtn.innerHTML = '<i class="fa-solid fa-copy"></i>'; }, 2000);
                });
            });
            btnGroup.appendChild(copyBtn);
            
            // Delete device button
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'btn btn-danger btn-icon-only';
            deleteBtn.style.background = 'rgba(244, 63, 94, 0.15)';
            deleteBtn.title = 'Delete Device';
            deleteBtn.innerHTML = `<i class="fa-solid fa-trash"></i>`;
            deleteBtn.addEventListener('click', () => deleteDevice(dev.id, dev.name));
            btnGroup.appendChild(deleteBtn);
            
            tdActions.appendChild(btnGroup);
            tr.appendChild(tdActions);
            
            devicesTableBody.appendChild(tr);
        });

        // Keep displaying QR Scanner if selected device is still active
        if (selectedDeviceId) {
            const matchedDev = devices.find(d => d.id === selectedDeviceId);
            if (matchedDev) {
                showQrForDevice(matchedDev);
            } else {
                stateQrWrapper.style.display = 'none';
                selectedDeviceId = null;
            }
        }
    }

    // Render device QR scanner state panel
    function showQrForDevice(dev) {
        qrDeviceTitle.textContent = `Scanning for: ${dev.name}`;
        
        if (dev.status === 'QR_CODE' && dev.qr) {
            stateQrWrapper.style.display = 'flex';
            qrImg.src = dev.qr;
            stateQrWrapper.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (dev.status === 'CONNECTED') {
            stateQrWrapper.style.display = 'none';
        } else if (dev.status === 'CONNECTING') {
            stateQrWrapper.style.display = 'flex';
            qrImg.src = ''; 
            qrDeviceTitle.textContent = `Initializing Connection for ${dev.name}...`;
            stateQrWrapper.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
            stateQrWrapper.style.display = 'flex';
            qrImg.src = '';
            qrDeviceTitle.textContent = `${dev.name} is Disconnected. Generating QR...`;
            stateQrWrapper.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    // Action: Disconnect device from WA
    async function logoutDevice(deviceId) {
        if (!confirm('Are you sure you want to disconnect? This will logout your WhatsApp and clear connection files.')) {
            return;
        }

        try {
            const res = await fetch(getApiUrl('/api/logout'), {
                method: 'POST',
                headers: getAdminHeader(),
                body: JSON.stringify({ deviceId })
            });
            
            if (res.ok) {
                loadConfig();
            } else {
                const data = await res.json();
                alert('Disconnect failed: ' + (data.error || 'Unknown error'));
            }
        } catch (err) {
            alert('Disconnect request failed due to network error.');
        }
    }

    // Action: Delete device from database
    async function deleteDevice(deviceId, name) {
        if (!confirm(`Are you sure you want to delete device "${name}"? This will terminate its session and delete all data permanently.`)) {
            return;
        }

        try {
            const res = await fetch(getApiUrl('/api/devices/delete'), {
                method: 'POST',
                headers: getAdminHeader(),
                body: JSON.stringify({ deviceId })
            });
            
            if (res.ok) {
                devices = devices.filter(d => d.id !== deviceId);
                if (selectedDeviceId === deviceId) {
                    selectedDeviceId = null;
                }
                renderDevicesTable();
                updateGlobalStatusHeader();
            } else {
                const data = await res.json();
                alert('Failed to delete device: ' + (data.error || 'Unknown error'));
            }
        } catch (err) {
            alert('Network error deleting device.');
        }
    }

    // Modal: Open config form
    function openEditConfig(dev) {
        inputConfigDeviceId.value = dev.id;
        inputConfigName.value = dev.name;
        inputWebhook.value = dev.webhookUrl || '';
        inputToken.value = dev.apiKey || '';
        
        // Reset security token input type to password on load
        if (inputToken) {
            inputToken.setAttribute('type', 'password');
            const icon = document.getElementById('icon-toggle-token');
            if (icon) {
                icon.className = 'fa-solid fa-eye';
            }
        }
        
        configResult.style.display = 'none';
        modalConfig.style.display = 'flex';
    }

    const closeModal = () => {
        modalConfig.style.display = 'none';
    };

    btnCloseModal.addEventListener('click', closeModal);
    btnCancelModal.addEventListener('click', closeModal);
    modalConfig.addEventListener('click', (e) => {
        if (e.target === modalConfig) closeModal();
    });

    // Toggle token input visibility in edit modal
    const btnToggleToken = document.getElementById('btn-toggle-token');
    if (btnToggleToken && inputToken) {
        btnToggleToken.addEventListener('click', () => {
            const isPassword = inputToken.getAttribute('type') === 'password';
            inputToken.setAttribute('type', isPassword ? 'text' : 'password');
            const icon = document.getElementById('icon-toggle-token');
            if (icon) {
                icon.className = isPassword ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
            }
        });
    }

    // Copy token inside edit modal
    const btnCopyEditToken = document.getElementById('btn-copy-edit-token');
    if (btnCopyEditToken && inputToken) {
        btnCopyEditToken.addEventListener('click', () => {
            if (!inputToken.value) return;
            navigator.clipboard.writeText(inputToken.value).then(() => {
                const icon = btnCopyEditToken.querySelector('i');
                if (icon) {
                    icon.className = 'fa-solid fa-check text-success';
                    setTimeout(() => {
                        icon.className = 'fa-solid fa-copy';
                    }, 2000);
                }
            });
        });
    }

    // Regenerate token in edit modal
    const btnRegenerateToken = document.getElementById('btn-regenerate-token');
    if (btnRegenerateToken && inputToken) {
        btnRegenerateToken.addEventListener('click', () => {
            if (!confirm('Are you sure you want to regenerate the API key? You will need to update your client integrations with the new token.')) {
                return;
            }
            // Generate crypto secure random 16 bytes hex token
            const array = new Uint8Array(16);
            window.crypto.getRandomValues(array);
            const newKey = 'wa_' + Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
            
            // Set the new value
            inputToken.value = newKey;
            
            // Make visible so the user sees it
            inputToken.setAttribute('type', 'text');
            const icon = document.getElementById('icon-toggle-token');
            if (icon) {
                icon.className = 'fa-solid fa-eye-slash';
            }
        });
    }

    // Form submission: Edit configuration
    formUpdateConfig.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        btnSaveConfig.disabled = true;
        btnSaveConfig.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Saving...';
        configResult.style.display = 'none';
        
        const deviceId = inputConfigDeviceId.value;
        const name = inputConfigName.value.trim();
        const webhookUrl = inputWebhook.value.trim();
        const apiKeyVal = inputToken.value.trim();
        
        try {
            const res = await fetch(getApiUrl('/api/config'), {
                method: 'POST',
                headers: getAdminHeader(),
                body: JSON.stringify({ deviceId, name, webhookUrl, apiKey: apiKeyVal })
            });
            const data = await res.json();
            
            if (res.ok) {
                configResult.className = 'alert-message alert-success';
                configResult.textContent = 'Configuration saved successfully!';
                configResult.style.display = 'block';
                
                await loadConfig();
                setTimeout(closeModal, 1200);
            } else {
                configResult.className = 'alert-message alert-danger';
                configResult.textContent = data.error || 'Failed to save configuration.';
                configResult.style.display = 'block';
            }
        } catch (err) {
            configResult.className = 'alert-message alert-danger';
            configResult.textContent = 'Network error saving configuration.';
            configResult.style.display = 'block';
        } finally {
            btnSaveConfig.disabled = false;
            btnSaveConfig.innerHTML = 'Save Changes';
        }
    });

    // Modal: Open Add Device form
    btnAddDevice.addEventListener('click', () => {
        inputDeviceName.value = '';
        addDeviceResult.style.display = 'none';
        modalAddDevice.style.display = 'flex';
    });

    const closeAddModal = () => {
        modalAddDevice.style.display = 'none';
    };

    btnCloseAddModal.addEventListener('click', closeAddModal);
    btnCancelAddModal.addEventListener('click', closeAddModal);
    modalAddDevice.addEventListener('click', (e) => {
        if (e.target === modalAddDevice) closeAddModal();
    });

    // Form submission: Add new device
    formAddDevice.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        btnSubmitAddDevice.disabled = true;
        btnSubmitAddDevice.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Adding...';
        addDeviceResult.style.display = 'none';
        
        const name = inputDeviceName.value.trim();
        
        try {
            const res = await fetch(getApiUrl('/api/devices'), {
                method: 'POST',
                headers: getAdminHeader(),
                body: JSON.stringify({ name })
            });
            const data = await res.json();
            
            if (res.ok) {
                addDeviceResult.className = 'alert-message alert-success';
                addDeviceResult.innerHTML = `<strong>Success!</strong> Device "${name}" added.<br>Token: <code>${data.device.apiKey}</code>`;
                addDeviceResult.style.display = 'block';
                
                selectedDeviceId = data.device.id;
                
                await loadConfig();
                
                setTimeout(() => {
                    closeAddModal();
                }, 2000);
            } else {
                addDeviceResult.className = 'alert-message alert-danger';
                addDeviceResult.textContent = data.error || 'Failed to add device.';
                addDeviceResult.style.display = 'block';
            }
        } catch (err) {
            addDeviceResult.className = 'alert-message alert-danger';
            addDeviceResult.textContent = 'Network error occurred.';
            addDeviceResult.style.display = 'block';
        } finally {
            btnSubmitAddDevice.disabled = false;
            btnSubmitAddDevice.innerHTML = 'Add Device';
        }
    });

    // 3. API Docs Interactive Language Tabs switching
    const docTabButtons = document.querySelectorAll('.docs-tabs-nav .doc-tab-btn');
    docTabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const nav = btn.parentElement;
            const endpoint = nav.getAttribute('data-endpoint');
            const lang = btn.getAttribute('data-lang');
            
            nav.querySelectorAll('.doc-tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const parentSection = nav.parentElement;
            parentSection.querySelectorAll('.docs-tab-content').forEach(content => {
                content.classList.remove('active');
            });
            
            const targetContent = parentSection.querySelector(`.${endpoint}-${lang}`);
            if (targetContent) {
                targetContent.classList.add('active');
            }
        });
    });

    // Dynamic Code Snippets updating for Fonnte-style API Docs
    function updateCodeSnippet() {
        const host = apiHost;
        const firstDevice = devices.find(d => d.apiKey);
        const keyVal = firstDevice ? firstDevice.apiKey : 'YOUR_API_KEY';
        const devId = firstDevice ? firstDevice.id : 'device_legacy';
        
        // 1. Text Message (POST /send) Code Snippets
        document.getElementById('code-text-curl').textContent = `curl -X POST ${host}/send \\\n` +
            `  -H "Authorization: ${keyVal}" \\\n` +
            `  -H "Content-Type: application/json" \\\n` +
            `  -d '{\n` +
            `    "target": "628123456789",\n` +
            `    "message": "Hello from WaApi Gateway!"\n` +
            `  }'`;
            
        document.getElementById('code-text-php').textContent = `<?php\n` +
            `$curl = curl_init();\n` +
            `curl_setopt_array($curl, array(\n` +
            `  CURLOPT_URL => '${host}/send',\n` +
            `  CURLOPT_RETURNTRANSFER => true,\n` +
            `  CURLOPT_ENCODING => '',\n` +
            `  CURLOPT_MAXREDIRS => 10,\n` +
            `  CURLOPT_TIMEOUT => 0,\n` +
            `  CURLOPT_FOLLOWLOCATION => true,\n` +
            `  CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,\n` +
            `  CURLOPT_CUSTOMREQUEST => 'POST',\n` +
            `  CURLOPT_POSTFIELDS => json_encode(array(\n` +
            `    'target' => '628123456789',\n` +
            `    'message' => 'Hello from WaApi Gateway!'\n` +
            `  )),\n` +
            `  CURLOPT_HTTPHEADER => array(\n` +
            `    'Authorization: ${keyVal}',\n` +
            `    'Content-Type: application/json'\n` +
            `  ),\n` +
            `));\n` +
            `$response = curl_exec($curl);\n` +
            `curl_close($curl);\n` +
            `echo $response;`;

        document.getElementById('code-text-node').textContent = `fetch('${host}/send', {\n` +
            `  method: 'POST',\n` +
            `  headers: {\n` +
            `    'Authorization': '${keyVal}',\n` +
            `    'Content-Type': 'application/json'\n` +
            `  },\n` +
            `  body: JSON.stringify({\n` +
            `    target: '628123456789',\n` +
            `    message: 'Hello from WaApi Gateway!'\n` +
            `  })\n` +
            `})\n` +
            `.then(res => res.json())\n` +
            `.then(data => console.log(data))\n` +
            `.catch(err => console.error(err));`;

        document.getElementById('code-text-python').textContent = `import requests\n` +
            `import json\n\n` +
            `url = "${host}/send"\n` +
            `payload = {\n` +
            `    "target": "628123456789",\n` +
            `    "message": "Hello from WaApi Gateway!"\n` +
            `}\n` +
            `headers = {\n` +
            `    "Authorization": "${keyVal}",\n` +
            `    "Content-Type": "application/json"\n` +
            `}\n\n` +
            `response = requests.post(url, json=payload, headers=headers)\n` +
            `print(response.json())`;

        // 2. Structured JSON Text Message (POST /api/send-message) Code Snippets
        document.getElementById('code-json-curl').textContent = `curl -X POST ${host}/api/send-message \\\n` +
            `  -H "Authorization: Bearer ${keyVal}" \\\n` +
            `  -H "Content-Type: application/json" \\\n` +
            `  -d '{\n` +
            `    "to": "628123456789",\n` +
            `    "message": "Hello from WaApi Gateway!"\n` +
            `  }'`;
            
        document.getElementById('code-json-php').textContent = `<?php\n` +
            `$curl = curl_init();\n` +
            `curl_setopt_array($curl, array(\n` +
            `  CURLOPT_URL => '${host}/api/send-message',\n` +
            `  CURLOPT_RETURNTRANSFER => true,\n` +
            `  CURLOPT_ENCODING => '',\n` +
            `  CURLOPT_MAXREDIRS => 10,\n` +
            `  CURLOPT_TIMEOUT => 0,\n` +
            `  CURLOPT_FOLLOWLOCATION => true,\n` +
            `  CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,\n` +
            `  CURLOPT_CUSTOMREQUEST => 'POST',\n` +
            `  CURLOPT_POSTFIELDS => json_encode(array(\n` +
            `    'to' => '628123456789',\n` +
            `    'message' => 'Hello from WaApi Gateway!'\n` +
            `  )),\n` +
            `  CURLOPT_HTTPHEADER => array(\n` +
            `    'Authorization: Bearer ${keyVal}',\n` +
            `    'Content-Type: application/json'\n` +
            `  ),\n` +
            `));\n` +
            `$response = curl_exec($curl);\n` +
            `curl_close($curl);\n` +
            `echo $response;`;

        document.getElementById('code-json-node').textContent = `fetch('${host}/api/send-message', {\n` +
            `  method: 'POST',\n` +
            `  headers: {\n` +
            `    'Authorization': 'Bearer ${keyVal}',\n` +
            `    'Content-Type': 'application/json'\n` +
            `  },\n` +
            `  body: JSON.stringify({\n` +
            `    to: '628123456789',\n` +
            `    message: 'Hello from WaApi Gateway!'\n` +
            `  })\n` +
            `})\n` +
            `.then(res => res.json())\n` +
            `.then(data => console.log(data))\n` +
            `.catch(err => console.error(err));`;

        document.getElementById('code-json-python').textContent = `import requests\n` +
            `import json\n\n` +
            `url = "${host}/api/send-message"\n` +
            `payload = {\n` +
            `    "to": "628123456789",\n` +
            `    "message": "Hello from WaApi Gateway!"\n` +
            `}\n` +
            `headers = {\n` +
            `    "Authorization": "Bearer ${keyVal}",\n` +
            `    "Content-Type": "application/json"\n` +
            `}\n\n` +
            `response = requests.post(url, json=payload, headers=headers)\n` +
            `print(response.json())`;

        // 3. Media Message (POST /api/send-media) Code Snippets
        document.getElementById('code-media-curl').textContent = `curl -X POST ${host}/api/send-media \\\n` +
            `  -H "Authorization: Bearer ${keyVal}" \\\n` +
            `  -H "Content-Type: application/json" \\\n` +
            `  -d '{\n` +
            `    "to": "628123456789",\n` +
            `    "url": "https://placehold.co/600x400/png",\n` +
            `    "caption": "Hello from WaApi Gateway!",\n` +
            `    "type": "image"\n` +
            `  }'`;
            
        document.getElementById('code-media-php').textContent = `<?php\n` +
            `$curl = curl_init();\n` +
            `curl_setopt_array($curl, array(\n` +
            `  CURLOPT_URL => '${host}/api/send-media',\n` +
            `  CURLOPT_RETURNTRANSFER => true,\n` +
            `  CURLOPT_ENCODING => '',\n` +
            `  CURLOPT_MAXREDIRS => 10,\n` +
            `  CURLOPT_TIMEOUT => 0,\n` +
            `  CURLOPT_FOLLOWLOCATION => true,\n` +
            `  CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,\n` +
            `  CURLOPT_CUSTOMREQUEST => 'POST',\n` +
            `  CURLOPT_POSTFIELDS => json_encode(array(\n` +
            `    'to' => '628123456789',\n` +
            `    'url' => 'https://placehold.co/600x400/png',\n` +
            `    'caption' => 'Hello from WaApi Gateway!',\n` +
            `    'type' => 'image'\n` +
            `  )),\n` +
            `  CURLOPT_HTTPHEADER => array(\n` +
            `    'Authorization: Bearer ${keyVal}',\n` +
            `    'Content-Type: application/json'\n` +
            `  ),\n` +
            `));\n` +
            `$response = curl_exec($curl);\n` +
            `curl_close($curl);\n` +
            `echo $response;`;

        document.getElementById('code-media-node').textContent = `fetch('${host}/api/send-media', {\n` +
            `  method: 'POST',\n` +
            `  headers: {\n` +
            `    'Authorization': 'Bearer ${keyVal}',\n` +
            `    'Content-Type': 'application/json'\n` +
            `  },\n` +
            `  body: JSON.stringify({\n` +
            `    to: '628123456789',\n` +
            `    url: 'https://placehold.co/600x400/png',\n` +
            `    caption: 'Hello from WaApi Gateway!',\n` +
            `    type: 'image'\n` +
            `  })\n` +
            `})\n` +
            `.then(res => res.json())\n` +
            `.then(data => console.log(data))\n` +
            `.catch(err => console.error(err));`;

        document.getElementById('code-media-python').textContent = `import requests\n` +
            `import json\n\n` +
            `url = "${host}/api/send-media"\n` +
            `payload = {\n` +
            `    "to": "628123456789",\n` +
            `    "url": "https://placehold.co/600x400/png",\n` +
            `    "caption": "Hello from WaApi Gateway!",\n` +
            `    "type": "image"\n` +
            `}\n` +
            `headers = {\n` +
            `    "Authorization": "Bearer ${keyVal}",\n` +
            `    "Content-Type": "application/json"\n` +
            `}\n\n` +
            `response = requests.post(url, json=payload, headers=headers)\n` +
            `print(response.json())`;

        // 4. Retrieve WA Groups (GET /api/devices/:deviceId/wa-groups) Code Snippets
        document.getElementById('code-groups-curl').textContent = `curl -X GET ${host}/api/devices/${devId}/wa-groups \\\n` +
            `  -H "Authorization: Bearer ${keyVal}"`;
            
        document.getElementById('code-groups-php').textContent = `<?php\n` +
            `$curl = curl_init();\n` +
            `curl_setopt_array($curl, array(\n` +
            `  CURLOPT_URL => '${host}/api/devices/${devId}/wa-groups',\n` +
            `  CURLOPT_RETURNTRANSFER => true,\n` +
            `  CURLOPT_ENCODING => '',\n` +
            `  CURLOPT_MAXREDIRS => 10,\n` +
            `  CURLOPT_TIMEOUT => 0,\n` +
            `  CURLOPT_FOLLOWLOCATION => true,\n` +
            `  CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,\n` +
            `  CURLOPT_CUSTOMREQUEST => 'GET',\n` +
            `  CURLOPT_HTTPHEADER => array(\n` +
            `    'Authorization: Bearer ${keyVal}'\n` +
            `  ),\n` +
            `));\n` +
            `$response = curl_exec($curl);\n` +
            `curl_close($curl);\n` +
            `echo $response;`;

        document.getElementById('code-groups-node').textContent = `fetch('${host}/api/devices/${devId}/wa-groups', {\n` +
            `  method: 'GET',\n` +
            `  headers: {\n` +
            `    'Authorization': 'Bearer ${keyVal}'\n` +
            `  }\n` +
            `})\n` +
            `.then(res => res.json())\n` +
            `.then(data => console.log(data))\n` +
            `.catch(err => console.error(err));`;

        document.getElementById('code-groups-python').textContent = `import requests\n\n` +
            `url = "${host}/api/devices/${devId}/wa-groups"\n` +
            `headers = {\n` +
            `    "Authorization": "Bearer ${keyVal}"\n` +
            `}\n\n` +
            `response = requests.get(url, headers=headers)\n` +
            `print(response.json())`;

        // 5. Gateway Status (GET /api/status) Code Snippets
        document.getElementById('code-status-curl').textContent = `curl -X GET ${host}/api/status \\\n` +
            `  -H "Authorization: Bearer ${keyVal}"`;
            
        document.getElementById('code-status-php').textContent = `<?php\n` +
            `$curl = curl_init();\n` +
            `curl_setopt_array($curl, array(\n` +
            `  CURLOPT_URL => '${host}/api/status',\n` +
            `  CURLOPT_RETURNTRANSFER => true,\n` +
            `  CURLOPT_ENCODING => '',\n` +
            `  CURLOPT_MAXREDIRS => 10,\n` +
            `  CURLOPT_TIMEOUT => 0,\n` +
            `  CURLOPT_FOLLOWLOCATION => true,\n` +
            `  CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,\n` +
            `  CURLOPT_CUSTOMREQUEST => 'GET',\n` +
            `  CURLOPT_HTTPHEADER => array(\n` +
            `    'Authorization: Bearer ${keyVal}'\n` +
            `  ),\n` +
            `));\n` +
            `$response = curl_exec($curl);\n` +
            `curl_close($curl);\n` +
            `echo $response;`;

        document.getElementById('code-status-node').textContent = `fetch('${host}/api/status', {\n` +
            `  method: 'GET',\n` +
            `  headers: {\n` +
            `    'Authorization': 'Bearer ${keyVal}'\n` +
            `  }\n` +
            `})\n` +
            `.then(res => res.json())\n` +
            `.then(data => console.log(data))\n` +
            `.catch(err => console.error(err));`;

        document.getElementById('code-status-python').textContent = `import requests\n\n` +
            `url = "${host}/api/status"\n` +
            `headers = {\n` +
            `    "Authorization": "Bearer ${keyVal}"\n` +
            `}\n\n` +
            `response = requests.get(url, headers=headers)\n` +
            `print(response.json())`;
    }

    // Setup Server-Sent Events (SSE) for Real-Time Status Updates
    function connectSSE() {
        if (eventSource) {
            eventSource.close();
        }
        
        eventSource = new EventSource(getApiUrl('/api/events'));
        
        eventSource.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                
                if (data.deleted) {
                    devices = devices.filter(d => d.id !== data.deviceId);
                    if (selectedDeviceId === data.deviceId) {
                        selectedDeviceId = null;
                    }
                } else {
                    const idx = devices.findIndex(d => d.id === data.deviceId);
                    if (idx !== -1) {
                        devices[idx] = data;
                    } else {
                        devices.push(data);
                    }
                }
                
                renderDevicesTable();
                updateGlobalStatusHeader();
                populateWaGroupDevices();
            } catch (err) {
                console.error("SSE parse error:", err);
            }
        };
        
        eventSource.onerror = (err) => {
            console.warn("SSE connection interrupted. Retrying in 3s...");
            badgeStatus.className = 'badge badge-disconnected';
            textStatus.textContent = 'Connecting...';
            setTimeout(connectSSE, 3000);
        };
    }

    // Send Test Message Form Handler
    formSend.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Sending...';
        
        sendResult.style.display = 'none';
        sendResult.className = 'alert-message';
        
        const to = inputTo.value.trim();
        const message = inputMessage.value.trim();
        
        const connectedDev = devices.find(d => d.status === 'CONNECTED');
        if (!connectedDev) {
            sendResult.classList.add('alert-danger');
            sendResult.innerHTML = `<strong>Error:</strong> No connected devices available. Please connect a WhatsApp device first.`;
            sendResult.style.display = 'block';
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Message';
            return;
        }

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${connectedDev.apiKey}`
        };
        
        try {
            const response = await fetch(getApiUrl('/api/send-message'), {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({ to, message })
            });
            
            const result = await response.json();
            
            if (response.ok) {
                sendResult.classList.add('alert-success');
                sendResult.innerHTML = `<strong>Success!</strong> Message sent via [${connectedDev.name}] successfully.<br><small>Message ID: ${result.id}</small>`;
                formSend.reset();
                loadConfig();
            } else {
                sendResult.classList.add('alert-danger');
                sendResult.innerHTML = `<strong>Error:</strong> ${result.error || result.reason || 'Failed to send message.'}`;
            }
        } catch (err) {
            sendResult.classList.add('alert-danger');
            sendResult.innerHTML = `<strong>Network Error:</strong> Cannot reach the API server.`;
        } finally {
            sendResult.style.display = 'block';
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Message';
        }
    });

    // Inputs listener to update docs live
    inputTo.addEventListener('input', updateCodeSnippet);
    inputMessage.addEventListener('input', updateCodeSnippet);

    // --- PHONEBOOK & GROUP CRUD LOGIC ---
    
    async function loadPhonebookData() {
        try {
            const res = await fetch(getApiUrl('/api/phonebook'));
            const data = await res.json();
            
            pbGroups = data.groups || [];
            pbContacts = data.contacts || [];
            
            // Populate group selectors
            populateGroupDropdowns();
            
            // Render tables
            renderGroupsTable();
            renderContactsTable();
        } catch (err) {
            console.error('Failed to load phonebook data:', err);
        }
    }

    function populateGroupDropdowns() {
        const filterSelect = document.getElementById('filter-contact-group');
        const formSelect = document.getElementById('select-contact-group');
        if (!filterSelect || !formSelect) return;
        
        // Save current selections
        const filterVal = filterSelect.value;
        const formVal = formSelect.value;
        
        // Clear
        filterSelect.innerHTML = '<option value="">All Groups</option>';
        formSelect.innerHTML = '<option value="">No Group</option>';
        
        pbGroups.forEach(g => {
            const opt1 = document.createElement('option');
            opt1.value = g.id;
            opt1.textContent = g.name;
            filterSelect.appendChild(opt1);
            
            const opt2 = document.createElement('option');
            opt2.value = g.id;
            opt2.textContent = g.name;
            formSelect.appendChild(opt2);
        });
        
        // Restore
        filterSelect.value = filterVal;
        formSelect.value = formVal;
    }

    function renderGroupsTable() {
        const tableBody = document.getElementById('groups-table-body');
        if (!tableBody) return;
        if (pbGroups.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="2" style="text-align: center; padding: 20px; color: var(--text-muted);">
                        No groups found. Click "Add Group" to create one.
                    </td>
                </tr>
            `;
            return;
        }
        
        tableBody.innerHTML = '';
        pbGroups.forEach(g => {
            const tr = document.createElement('tr');
            
            const tdName = document.createElement('td');
            tdName.textContent = g.name;
            tr.appendChild(tdName);
            
            const tdAction = document.createElement('td');
            tdAction.innerHTML = `
                <div class="action-buttons">
                    <button class="btn btn-primary btn-icon-only btn-edit-group" title="Edit Group">
                        <i class="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button class="btn btn-danger btn-icon-only btn-delete-group" title="Delete Group" style="background: rgba(244, 63, 94, 0.15)">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            `;
            
            // Attach event listeners
            tdAction.querySelector('.btn-edit-group').addEventListener('click', () => openEditGroupModal(g));
            tdAction.querySelector('.btn-delete-group').addEventListener('click', () => deleteGroup(g.id, g.name));
            
            tr.appendChild(tdAction);
            tableBody.appendChild(tr);
        });
    }

    function renderContactsTable() {
        const tableBody = document.getElementById('contacts-table-body');
        if (!tableBody) return;
        
        const filterEl = document.getElementById('filter-contact-group');
        const filterVal = filterEl ? filterEl.value : '';
        
        const filteredContacts = filterVal 
            ? pbContacts.filter(c => c.groupId === filterVal)
            : pbContacts;
            
        if (filteredContacts.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; padding: 20px; color: var(--text-muted);">
                        No contacts found. Click "Add Contact" to create one.
                    </td>
                </tr>
            `;
            return;
        }
        
        tableBody.innerHTML = '';
        filteredContacts.forEach(c => {
            const tr = document.createElement('tr');
            
            const tdName = document.createElement('td');
            tdName.textContent = c.name;
            tr.appendChild(tdName);
            
            const tdNumber = document.createElement('td');
            tdNumber.textContent = c.number;
            tr.appendChild(tdNumber);
            
            const tdGroup = document.createElement('td');
            const groupObj = pbGroups.find(g => g.id === c.groupId);
            tdGroup.textContent = groupObj ? groupObj.name : '-';
            tr.appendChild(tdGroup);
            
            const tdAction = document.createElement('td');
            tdAction.innerHTML = `
                <div class="action-buttons">
                    <button class="btn btn-primary btn-icon-only btn-edit-contact" title="Edit Contact">
                        <i class="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button class="btn btn-danger btn-icon-only btn-delete-contact" title="Delete Contact" style="background: rgba(244, 63, 94, 0.15)">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            `;
            
            // Attach event listeners
            tdAction.querySelector('.btn-edit-contact').addEventListener('click', () => openEditContactModal(c));
            tdAction.querySelector('.btn-delete-contact').addEventListener('click', () => deleteContact(c.id, c.name));
            
            tr.appendChild(tdAction);
            tableBody.appendChild(tr);
        });
    }

    // Group Modal DOM & Events
    const modalGroup = document.getElementById('modal-group');
    const formGroup = document.getElementById('form-group');
    const inputGroupId = document.getElementById('input-group-id');
    const inputGroupName = document.getElementById('input-group-name');
    const modalGroupTitle = document.getElementById('modal-group-title');
    const btnAddGroup = document.getElementById('btn-add-group');
    const btnCloseGroupModal = document.getElementById('btn-close-group-modal');
    const btnCancelGroupModal = document.getElementById('btn-cancel-group-modal');
    
    if (btnAddGroup) {
        btnAddGroup.addEventListener('click', () => {
            if (modalGroupTitle) modalGroupTitle.innerHTML = '<i class="fa-solid fa-users text-primary"></i> Add Group';
            if (inputGroupId) inputGroupId.value = '';
            if (inputGroupName) inputGroupName.value = '';
            if (modalGroup) modalGroup.style.display = 'flex';
        });
    }
    
    const closeGroupModal = () => { if (modalGroup) modalGroup.style.display = 'none'; };
    if (btnCloseGroupModal) btnCloseGroupModal.addEventListener('click', closeGroupModal);
    if (btnCancelGroupModal) btnCancelGroupModal.addEventListener('click', closeGroupModal);
    if (modalGroup) {
        modalGroup.addEventListener('click', (e) => {
            if (e.target === modalGroup) closeGroupModal();
        });
    }
    
    function openEditGroupModal(g) {
        if (modalGroupTitle) modalGroupTitle.innerHTML = '<i class="fa-solid fa-users text-primary"></i> Edit Group';
        if (inputGroupId) inputGroupId.value = g.id;
        if (inputGroupName) inputGroupName.value = g.name;
        if (modalGroup) modalGroup.style.display = 'flex';
    }
    
    if (formGroup) {
        formGroup.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = inputGroupId.value;
            const name = inputGroupName.value.trim();
            
            try {
                const res = await fetch(getApiUrl('/api/phonebook/groups'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id, name })
                });
                if (res.ok) {
                    closeGroupModal();
                    loadPhonebookData();
                } else {
                    const errData = await res.json();
                    alert('Failed to save group: ' + (errData.error || 'Unknown error'));
                }
            } catch (err) {
                alert('Network error saving group.');
            }
        });
    }
    
    async function deleteGroup(id, name) {
        if (!confirm(`Are you sure you want to delete group "${name}"? Contacts in this group will not be deleted, but will be set to "No Group".`)) {
            return;
        }
        try {
            const res = await fetch(getApiUrl(`/api/phonebook/groups/${id}`), {
                method: 'DELETE'
            });
            if (res.ok) {
                loadPhonebookData();
            } else {
                const errData = await res.json();
                alert('Failed to delete group: ' + (errData.error || 'Unknown error'));
            }
        } catch (err) {
            alert('Network error deleting group.');
        }
    }

    // Contact Modal DOM & Events
    const modalContact = document.getElementById('modal-contact');
    const formContact = document.getElementById('form-contact');
    const inputContactId = document.getElementById('input-contact-id');
    const inputContactName = document.getElementById('input-contact-name');
    const inputContactNumber = document.getElementById('input-contact-number');
    const selectContactGroup = document.getElementById('select-contact-group');
    const modalContactTitle = document.getElementById('modal-contact-title');
    const btnAddContact = document.getElementById('btn-add-contact');
    const btnCloseContactModal = document.getElementById('btn-close-contact-modal');
    const btnCancelContactModal = document.getElementById('btn-cancel-contact-modal');
    
    if (btnAddContact) {
        btnAddContact.addEventListener('click', () => {
            if (modalContactTitle) modalContactTitle.innerHTML = '<i class="fa-solid fa-user text-primary"></i> Add Contact';
            if (inputContactId) inputContactId.value = '';
            if (inputContactName) inputContactName.value = '';
            if (inputContactNumber) inputContactNumber.value = '';
            if (selectContactGroup) selectContactGroup.value = '';
            if (modalContact) modalContact.style.display = 'flex';
        });
    }
    
    const closeContactModal = () => { if (modalContact) modalContact.style.display = 'none'; };
    if (btnCloseContactModal) btnCloseContactModal.addEventListener('click', closeContactModal);
    if (btnCancelContactModal) btnCancelContactModal.addEventListener('click', closeContactModal);
    if (modalContact) {
        modalContact.addEventListener('click', (e) => {
            if (e.target === modalContact) closeContactModal();
        });
    }
    
    function openEditContactModal(c) {
        if (modalContactTitle) modalContactTitle.innerHTML = '<i class="fa-solid fa-user text-primary"></i> Edit Contact';
        if (inputContactId) inputContactId.value = c.id;
        if (inputContactName) inputContactName.value = c.name;
        if (inputContactNumber) inputContactNumber.value = c.number;
        if (selectContactGroup) selectContactGroup.value = c.groupId || '';
        if (modalContact) modalContact.style.display = 'flex';
    }
    
    if (formContact) {
        formContact.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = inputContactId.value;
            const name = inputContactName.value.trim();
            const number = inputContactNumber.value.trim();
            const groupId = selectContactGroup.value;
            
            try {
                const res = await fetch(getApiUrl('/api/phonebook/contacts'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id, name, number, groupId })
                });
                if (res.ok) {
                    closeContactModal();
                    loadPhonebookData();
                } else {
                    const errData = await res.json();
                    alert('Failed to save contact: ' + (errData.error || 'Unknown error'));
                }
            } catch (err) {
                alert('Network error saving contact.');
            }
        });
    }
    
    async function deleteContact(id, name) {
        if (!confirm(`Are you sure you want to delete contact "${name}"?`)) {
            return;
        }
        try {
            const res = await fetch(getApiUrl(`/api/phonebook/contacts/${id}`), {
                method: 'DELETE'
            });
            if (res.ok) {
                loadPhonebookData();
            } else {
                const errData = await res.json();
                alert('Failed to delete contact: ' + (errData.error || 'Unknown error'));
            }
        } catch (err) {
            alert('Network error deleting contact.');
        }
    }
    
    // Group filter listener
    const filterEl = document.getElementById('filter-contact-group');
    if (filterEl) {
        filterEl.addEventListener('change', renderContactsTable);
    }

    // --- WA GROUP LISTING LOGIC ---
    const selectWaGroupDevice = document.getElementById('select-wa-group-device');
    const waGroupsTableBody = document.getElementById('wa-groups-table-body');
    const btnUpdateWaGroups = document.getElementById('btn-update-wa-groups');
    
    function populateWaGroupDevices() {
        if (!selectWaGroupDevice) return;
        const val = selectWaGroupDevice.value;
        selectWaGroupDevice.innerHTML = '<option value="">Select a connected device...</option>';
        
        devices.forEach(dev => {
            if (dev.status === 'CONNECTED') {
                const opt = document.createElement('option');
                opt.value = dev.id;
                opt.textContent = `${dev.name} (${dev.phoneNumber ? '+' + dev.phoneNumber : dev.id})`;
                selectWaGroupDevice.appendChild(opt);
            }
        });
        
        selectWaGroupDevice.value = val;
        // If current selection is no longer valid/connected, clear the table
        if (val && !devices.some(d => d.id === val && d.status === 'CONNECTED')) {
            selectWaGroupDevice.value = '';
            if (waGroupsTableBody) {
                waGroupsTableBody.innerHTML = `
                    <tr>
                        <td colspan="2" style="text-align: center; padding: 40px; color: var(--text-muted);">
                            Please select a connected device above.
                        </td>
                    </tr>
                `;
            }
        }
    }
    
    if (selectWaGroupDevice) {
        selectWaGroupDevice.addEventListener('change', () => {
            const devId = selectWaGroupDevice.value;
            if (!devId) {
                if (waGroupsTableBody) {
                    waGroupsTableBody.innerHTML = `
                        <tr>
                            <td colspan="2" style="text-align: center; padding: 40px; color: var(--text-muted);">
                                Please select a connected device above.
                            </td>
                        </tr>
                    `;
                }
                return;
            }
            fetchWaGroups(devId);
        });
    }
    
    async function fetchWaGroups(deviceId) {
        if (!waGroupsTableBody) return;
        waGroupsTableBody.innerHTML = `
            <tr>
                <td colspan="2" style="text-align: center; padding: 40px; color: var(--text-muted);">
                    <div class="spinner" style="margin: 0 auto 15px; width: 30px; height: 30px;"></div>
                    Fetching groups from WhatsApp...
                </td>
            </tr>
        `;
        
        try {
            const res = await fetch(getApiUrl(`/api/devices/${deviceId}/wa-groups`));
            if (res.ok) {
                const data = await res.json();
                renderWaGroups(data.groups || []);
            } else {
                const data = await res.json();
                waGroupsTableBody.innerHTML = `
                    <tr>
                        <td colspan="2" style="text-align: center; padding: 40px; color: var(--danger);">
                            <i class="fa-solid fa-circle-exclamation" style="font-size: 2rem; margin-bottom: 10px; display: block;"></i>
                            Failed to load groups: ${data.error || 'Unknown error'}
                        </td>
                    </tr>
                `;
            }
        } catch (err) {
            waGroupsTableBody.innerHTML = `
                <tr>
                    <td colspan="2" style="text-align: center; padding: 40px; color: var(--danger);">
                        <i class="fa-solid fa-circle-exclamation" style="font-size: 2rem; margin-bottom: 10px; display: block;"></i>
                        Network error loading WhatsApp groups.
                    </td>
                </tr>
            `;
        }
    }
    
    function renderWaGroups(groupsList) {
        if (!waGroupsTableBody) return;
        if (groupsList.length === 0) {
            waGroupsTableBody.innerHTML = `
                <tr>
                    <td colspan="2" style="text-align: center; padding: 40px; color: var(--text-muted);">
                        No WhatsApp groups found on this account.
                    </td>
                </tr>
            `;
            return;
        }
        
        waGroupsTableBody.innerHTML = '';
        groupsList.forEach(g => {
            const tr = document.createElement('tr');
            
            const tdId = document.createElement('td');
            tdId.style.fontFamily = 'monospace';
            tdId.style.fontSize = '0.85rem';
            tdId.textContent = g.id;
            tr.appendChild(tdId);
            
            const tdName = document.createElement('td');
            tdName.style.fontWeight = '500';
            tdName.textContent = g.name;
            tr.appendChild(tdName);
            
            waGroupsTableBody.appendChild(tr);
        });
    }
    
    if (btnUpdateWaGroups) {
        btnUpdateWaGroups.addEventListener('click', () => {
            const devId = selectWaGroupDevice.value;
            if (!devId) {
                alert('Please select a connected device first.');
                return;
            }
            fetchWaGroups(devId);
        });
    }

    // Settings Modal Listeners
    if (btnSettingsToggle) {
        btnSettingsToggle.addEventListener('click', () => {
            if (inputApiUrl) {
                inputApiUrl.value = apiHost;
            }
            if (modalSettings) {
                modalSettings.style.display = 'flex';
            }
        });
    }

    const closeSettingsModal = () => {
        if (modalSettings) modalSettings.style.display = 'none';
    };

    if (btnCloseSettingsModal) btnCloseSettingsModal.addEventListener('click', closeSettingsModal);
    if (btnCancelSettingsModal) btnCancelSettingsModal.addEventListener('click', closeSettingsModal);
    if (modalSettings) {
        modalSettings.addEventListener('click', (e) => {
            if (e.target === modalSettings) closeSettingsModal();
        });
    }

    if (formSettings) {
        formSettings.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (inputApiUrl) {
                let newUrl = inputApiUrl.value.trim();
                if (newUrl) {
                    localStorage.setItem('wa_api_host', newUrl);
                    // Sync profile API Host to Cloudflare D1
                    await updateApiHostOnServer(newUrl);
                    closeSettingsModal();
                    // Reload page to reinitialize all requests and SSE connections with new URL
                    window.location.reload();
                }
            }
        });
    }

    // Logout Action
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            if (confirm('Are you sure you want to log out?')) {
                localStorage.removeItem('waapi_session_token');
                localStorage.removeItem('waapi_user_email');
                window.location.replace('login.html');
            }
        });
    }

    // Set initial user info in sidebar if stored in localStorage
    const localEmail = localStorage.getItem('waapi_user_email');
    const userDisplayEmail = document.getElementById('user-display-email');
    const userAvatarInitial = document.getElementById('user-avatar-initial');
    if (localEmail) {
        if (userDisplayEmail) userDisplayEmail.textContent = localEmail;
        if (userAvatarInitial) userAvatarInitial.textContent = localEmail[0].toUpperCase();
    }

    // Sync profile and API host with D1 database
    syncProfile();

    // Initial load and connections
    loadConfig();
    connectSSE();
});
