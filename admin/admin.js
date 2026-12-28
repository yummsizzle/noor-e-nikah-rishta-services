console.log("[ADMIN DEBUG] admin.js loaded");
const fieldMapToDb = {
    'Registering For': 'registering_for', 'Full Name': 'full_name', 'Gender': 'gender', 'Date of Birth': 'date_of_birth',
    'Age': 'age', 'Marital Status': 'marital_status', 'Height': 'height', 'Education': 'education',
    'Occupation': 'occupation', 'Salary': 'salary', 'Salary (₹)': 'salary',
    'City': 'city', 'State': 'state', 'Mother Tongue': 'mother_tongue', 'Languages Known': 'languages_known',
    'Skin Colour': 'skin_colour',
    'Father Occupation': 'father_occupation', "Father's Occupation": 'father_occupation',
    'Mother Occupation': 'mother_occupation', "Mother's Occupation": 'mother_occupation',
    'Brothers': 'brothers', 'Sisters': 'sisters',
    'Native Place': 'native_place', 'Family Location': 'family_location', 'Family Type': 'family_type',
    'Surname / Biradari': 'surname_biradari',
    'Maslak': 'maslak', 'Maslak / Religious Background': 'maslak',
    'Maslak Preference': 'maslak_preference', 'Religious Preference': 'maslak_preference',
    'About Candidate': 'about_candidate', 'Preferred Age Range': 'preferred_age_range', 'Preferred Location': 'preferred_location',
    'Preferred Education': 'preferred_education', 'Preferred Profession': 'preferred_profession', 'Other Preferences': 'other_preferences',
    'Guardian Name': 'guardian_name', 'Relationship': 'relationship', 'Mobile': 'mobile', 'WhatsApp': 'whatsapp',
    'Preferred Contact Time': 'preferred_contact_time', 'Photo Attached': 'photo_attached',
    'Email Address': 'email'
};
const dbMapToUI = {};
for(let k in fieldMapToDb) {
    if (!dbMapToUI[fieldMapToDb[k]]) {
        dbMapToUI[fieldMapToDb[k]] = k;
    }
}

const STORE = 'noorEnikahSubmissions';
let profiles = [];
window.getProfiles = () => profiles;
window.setProfiles = (val) => { profiles = val; };
window.getCurrentView = () => currentView;
window.getListType = () => listType;

// Supabase Data Mapping


function convertFromDb(row) {
    let uiData = {
        id: row.id,
        profileId: row.profile_id,
        photoUrl: row.photo_url,
        status: row.status,
        isPaid99: Boolean(row.is_paid_99 === true),
        notes: row.notes || [],
        followUpDate: row.follow_up_date,
        followUpNote: row.follow_up_note,
        followUpTime: row.follow_up_time,
        contactedAt: row.contacted_at,
        closedAt: row.closed_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
    for(let k in row) {
        if(dbMapToUI[k]) uiData[dbMapToUI[k]] = row[k] !== null ? row[k].toString() : '';
    }
    // Backward-compatible field aliases & direct mappings so UI keys always match database values
    uiData['Surname / Biradari'] = row.surname_biradari || uiData['Surname / Biradari'] || '';
    uiData["Father's Occupation"] = row.father_occupation || uiData['Father Occupation'] || '';
    uiData['Father Occupation'] = row.father_occupation || uiData["Father's Occupation"] || '';
    uiData["Mother's Occupation"] = row.mother_occupation || uiData['Mother Occupation'] || '';
    uiData['Mother Occupation'] = row.mother_occupation || uiData["Mother's Occupation"] || '';
    uiData['Maslak'] = row.maslak || uiData['Maslak'] || '';
    uiData['Maslak / Religious Background'] = row.maslak || uiData['Maslak'] || '';
    uiData['Maslak Preference'] = row.maslak_preference || uiData['Maslak Preference'] || '';
    uiData['Religious Preference'] = row.maslak_preference || uiData['Religious Preference'] || '';
    uiData['Email Address'] = row.email || uiData['Email Address'] || '';
    uiData['Native Place'] = row.native_place || row.family_location || uiData['Native Place'] || uiData['Family Location'] || '';
    uiData['Family Location'] = uiData['Native Place'];
    uiData['Residential Address'] = row.native_place || row.family_location || uiData['Native Place'] || row.city || uiData['City'] || '';
    uiData['City'] = row.city || uiData['City'] || '';
    uiData['State'] = row.state || uiData['State'] || '';
    uiData['Salary'] = (row.salary !== null && row.salary !== undefined) ? String(row.salary) : '';
    uiData['Salary (₹)'] = uiData['Salary'];
    uiData['Skin Colour'] = row.skin_colour || uiData['Skin Colour'] || '';

    return uiData;
}

function formatSalary(val) {
    if (val === null || val === undefined || val === '') return '—';
    const num = Number(String(val).replace(/[^\d.]/g, ''));
    if (isNaN(num) || num < 0) return '—';
    return '₹' + Math.round(num).toLocaleString('en-IN');
}
let currentView = 'dashboard';
let listType = 'all';
let currentPage = 1;
const PAGE_SIZE = 10;
let selectedProfileIds = new Set();
window.selectedProfileIds = selectedProfileIds;
let shareModalState = {
    type: 'single',
    profiles: [],
    includeContact: false,
    queue: [],
    existingShares: [],
    recipientSearch: '',
    sharesLoaded: false
};
window.shareModalState = shareModalState;
window._sessionProfileShareLogs = window._sessionProfileShareLogs || {};
let activeFilters = {};
let activeProfileIndex = null;
let isEditMode = false;
let isDataLoading = false;
let isExportInProgress = false;

// Custom UI Dialog
function showDialog(type, title, message, onConfirm = null, showInput = false, inputType = 'textarea', options = [], initialValue = '', confirmBtnText = 'Confirm', cancelBtnText = 'Cancel') {
    lockModalScroll();
    let inputHtml = '';
    if (showInput) {
        if (inputType === 'select') {
            inputHtml = `<select id="dialogInput" class="w-full bg-white border border-gold/30 p-3.5 rounded-xl mb-4 text-[16px] md:text-sm focus:outline-none focus:border-wine">` + 
                        options.map(o => `<option value="${o}" ${o === initialValue ? 'selected' : ''}>${o}</option>`).join('') + `</select>`;
        } else {
            const escapedVal = (initialValue || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
            inputHtml = `<textarea id="dialogInput" class="w-full bg-[#FAF8F5] border border-gold/40 p-3.5 rounded-xl mb-4 text-[15px] md:text-sm text-wine focus:outline-none focus:border-wine transition" rows="4" placeholder="Type here...">${escapedVal}</textarea>`;
        }
    }

    const confirmBtnClass = type === 'danger' 
        ? 'bg-[#C9436B] hover:bg-[#A82B50] text-white' 
        : 'btn-wine';

    const dialogHTML = `
    <div id="tempDialog" class="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4">
        <div class="absolute inset-0 bg-[#320A16]/60 backdrop-blur-sm" onclick="closeTempDialog()"></div>
        <div class="relative bg-ivory w-full max-w-md max-h-[90vh] rounded-[20px] shadow-2xl p-5 sm:p-6 border border-gold/20 flex flex-col animate-slide-up md:animate-none">
            <h3 class="font-serif text-xl sm:text-2xl text-wine font-semibold mb-2 text-center shrink-0">${title}</h3>
            <div class="overflow-y-auto custom-scrollbar my-2 max-h-[55vh] px-1 text-left sm:text-center">
                <p class="text-wine/80 text-xs sm:text-sm leading-relaxed whitespace-pre-line break-words">${message}</p>
                ${inputHtml}
            </div>
            <div class="flex flex-col-reverse sm:flex-row w-full gap-2.5 pt-3 mt-1 border-t border-gold/15 shrink-0">
                <button onclick="closeTempDialog()" class="w-full py-2.5 sm:py-3 bg-[#FAF8F5] border border-gold/20 text-wine rounded-xl text-sm font-medium hover:bg-white transition">${cancelBtnText}</button>
                <button id="dialogConfirmBtn" class="w-full py-2.5 sm:py-3 ${confirmBtnClass} rounded-xl text-sm font-medium shadow-md transition">${confirmBtnText}</button>
            </div>
        </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', dialogHTML);
    const inputEl = document.getElementById('dialogInput');
    if (inputEl) {
        setTimeout(() => {
            inputEl.focus();
            if (inputType !== 'select') {
                inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
            }
        }, 100);
    }
    document.getElementById('dialogConfirmBtn').onclick = () => {
        let val = showInput ? document.getElementById('dialogInput').value : true;
        closeTempDialog();
        if(onConfirm) onConfirm(val);
    };
}

function closeTempDialog() {
    const el = document.getElementById('tempDialog');
    if (el) el.remove();
    unlockModalScroll();
}

// Data Load (Supabase)
async function loadData() {
    isDataLoading = true;
    try {
        const loginScreen = document.getElementById('loginScreen');
        if (loginScreen && !loginScreen.classList.contains('hidden')) {
            console.warn("[ADMIN DEBUG] loadData blocked: user not authenticated or unauthorized.");
            return;
        }
        console.log("[ADMIN DEBUG] loadData started");
        console.log("[ADMIN DEBUG] Supabase paginated select started");

        const BATCH_SIZE = 1000;
        const allRows = [];
        const seenRowIds = new Set();
        let expectedDbCount = null;
        let lastStatus = null;

        for (let pageIndex = 0; pageIndex < 100; pageIndex++) {
            const from = pageIndex * BATCH_SIZE;
            const to = from + BATCH_SIZE - 1;
            const selectOptions = pageIndex === 0 ? { count: 'exact' } : undefined;
            const { data: batch, error, status, count } = await window.supabaseClient
                .from('profiles')
                .select('*', selectOptions)
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })
                .range(from, to);

            lastStatus = status;
            if (error) {
                console.error("[ADMIN DEBUG] loadData SELECT error:", error);
                throw error;
            }
            if (pageIndex === 0 && typeof count === 'number') {
                expectedDbCount = count;
            }

            const batchRows = Array.isArray(batch) ? batch : [];
            for (const row of batchRows) {
                if (row && row.id && !seenRowIds.has(row.id)) {
                    seenRowIds.add(row.id);
                    allRows.push(row);
                } else if (row && !row.id) {
                    allRows.push(row);
                }
            }

            if (batchRows.length < BATCH_SIZE) {
                break;
            }
            if (expectedDbCount !== null && allRows.length >= expectedDbCount) {
                break;
            }
        }

        console.log("[ADMIN DEBUG] Supabase select finished");
        console.log("[ADMIN DEBUG] HTTP status:", lastStatus);
        if (expectedDbCount !== null && allRows.length !== expectedDbCount) {
            console.error("[ADMIN DEBUG] Paginated retrieval mismatch:", { fetched: allRows.length, expectedDbCount });
        }

        const inputLength = allRows.length;
        console.log(`[ADMIN DEBUG] rows returned = ${inputLength}`);
        console.log(`[ADMIN DEBUG] convertFromDb input = ${inputLength}`);

        profiles = allRows.map(convertFromDb);
        console.log(`[ADMIN DEBUG] convertFromDb output = ${profiles.length}`);
        console.log(`[ADMIN DEBUG] profiles array length = ${profiles.length}`);

        // Prune any stale selected IDs that are no longer present in loaded profiles
        const loadedIdSet = new Set(profiles.map(p => p.id));
        Array.from(selectedProfileIds).forEach(id => {
            if (!loadedIdSet.has(id)) selectedProfileIds.delete(id);
        });

        injectFilterUI();
        populateFilters();
        updateExportViewCounts();
        await fetchAllProfileShares();
        await fetchAllConfirmedPairsForAdmin();
        updateSidebarBadges();

        console.log(`[ADMIN DEBUG] currentView: ${currentView}`);
        if (currentView === 'dashboard') {
            console.log("[ADMIN DEBUG] renderDashboard called");
            initDashboard();
        } else if (currentView === 'export') {
            initExportView();
        } else if (currentView === 'followups') {
            refreshFollowUpsView();
        } else if (currentView === 'paid99') {
            renderPaid99View();
        } else if (currentView === 'nikah-done') {
            refreshNikahDoneView();
        } else {
            renderListView();
        }

        subscribeToRealtime();
    } catch(e) {
        console.error("Error loading profiles:", e);
        profiles = [];
    } finally {
        isDataLoading = false;
    }
}

// Supabase Realtime logic
let realtimeSubscription = null;

function subscribeToRealtime() {
    if (realtimeSubscription) return; // Prevent duplicate subscriptions

    realtimeSubscription = window.supabaseClient
        .channel('admin-profiles-channel')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, payload => {
            handleRealtimeEvent(payload);
        })
        .subscribe(status => {
            console.log("[Realtime] Channel status:", status);
        });
}

function handleRealtimeEvent(payload) {
    console.log("[Realtime] EVENT RECEIVED:", payload.eventType);
    
    const { eventType, new: newRow, old: oldRow } = payload;
    let changed = false;

    const activeProfileId = (activeProfileIndex !== null && activeProfileIndex >= 0 && activeProfileIndex < profiles.length) 
        ? profiles[activeProfileIndex].id 
        : null;

    if (eventType === 'INSERT') {
        console.log("[Realtime] INSERT profile id:", newRow.id, "name:", newRow.full_name);
        const newProfile = convertFromDb(newRow);
        if (!profiles.some(p => p.id === newProfile.id)) {
            console.log(`[Admin] profiles count BEFORE: ${profiles.length}`);
            profiles.unshift(newProfile);
            changed = true;
            console.log(`[Admin] profiles count AFTER: ${profiles.length}`);
        } else {
            console.warn("[Realtime] Duplicate insert detected, ignoring.");
        }
    } else if (eventType === 'UPDATE') {
        console.log("[Realtime] UPDATE profile id:", newRow.id);
        const updatedProfile = convertFromDb(newRow);
        const idx = profiles.findIndex(p => p.id === updatedProfile.id);
        if (idx !== -1) {
            profiles[idx] = updatedProfile;
            changed = true;
        }
    } else if (eventType === 'DELETE') {
        console.log("[Realtime] DELETE profile id:", oldRow.id);
        const origLen = profiles.length;
        profiles = profiles.filter(p => p.id !== oldRow.id);
        if (profiles.length !== origLen) changed = true;
    }

    if (changed) {
        console.log("[Admin] UI re-rendering due to realtime change.");
        if (activeProfileId) {
            activeProfileIndex = profiles.findIndex(p => p.id === activeProfileId);
        }

        updateSidebarBadges();
        if (currentView === 'dashboard') {
            initDashboard();
        } else {
            renderListView(); // Any other view is a list view
        }
        
        if (!document.getElementById('profileModal').classList.contains('hidden') && !isEditMode) {
            if (activeProfileIndex !== -1) {
                renderProfileModal();
            } else {
                closeModal();
            }
        }
    }
}

function saveData() { /* Removed in favor of direct Supabase updates */ }

// Helper: Read stored route or URL hash to preserve Admin view
function getStoredOrHashView() {
    try {
        const hash = window.location.hash ? window.location.hash.replace('#', '').trim() : '';
        const stored = sessionStorage.getItem('noor_admin_active_view');
        const validViews = ['dashboard', 'all', 'pending', 'reviewed', 'shortlisted', 'followup', 'followups', 'contacted', 'closed', 'cancelled', 'notes', 'paid99', 'nikah-done', 'pairs', 'matching', 'export', 'settings', 'help'];
        if (hash && validViews.includes(hash)) return hash;
        if (stored && validViews.includes(stored)) return stored;
    } catch(e) {}
    return 'dashboard';
}

// Designated Administrator identity constants
const AUTHORIZED_ADMIN_UID = '0aef2513-034c-4940-a611-e43ae188190f';
const AUTHORIZED_ADMIN_EMAIL = 'yummsizzle@gmail.com';

function isAuthorizedAdmin(user) {
    if (!user || !user.id) return false;
    // Authoritative check: authenticated user's actual UID must match the designated Admin UID
    return user.id === AUTHORIZED_ADMIN_UID;
}

if (typeof window !== 'undefined') {
    window.AUTHORIZED_ADMIN_UID = AUTHORIZED_ADMIN_UID;
    window.AUTHORIZED_ADMIN_EMAIL = AUTHORIZED_ADMIN_EMAIL;
    window.isAuthorizedAdmin = isAuthorizedAdmin;
}

function hideAuthLoading() {
    const splash = document.getElementById('authLoadingScreen');
    if (splash) {
        splash.classList.add('transition-opacity', 'duration-200', 'opacity-0');
        setTimeout(() => splash.classList.add('hidden'), 200);
    }
}

function showLoginScreen(errorText) {
    hideAuthLoading();
    const loginScreen = document.getElementById('loginScreen');
    if (loginScreen) loginScreen.classList.remove('hidden');
    if (errorText) {
        const loginError = document.getElementById('loginError');
        if (loginError) {
            loginError.textContent = errorText;
            loginError.classList.remove('hidden');
        }
    }
}

function escapeHtml(str) {
    if (str === undefined || str === null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
if (typeof window !== 'undefined') {
    window.escapeHtml = escapeHtml;
}

// Initialization
async function initializeAuth() {
    console.log("[ADMIN DEBUG] initializeAuth started");

    // Safety check for supabaseClient
    if (!window.supabaseClient || !window.supabaseClient.auth) {
        console.error("[ADMIN CRITICAL] Supabase client not initialized before initializeAuth()!");
        showLoginScreen("System initialization error. Please reload.");
        return;
    }

    // Safety check: Never allow password recovery link to open admin dashboard directly
    if (window.location.hash && (window.location.hash.includes('type=recovery') || window.location.hash.includes('error_code='))) {
        console.log("[ADMIN DEBUG] Recovery hash detected on admin page, redirecting to reset-password.html");
        window.location.href = '/admin/reset-password.html' + window.location.hash;
        return;
    }

    // Check for prefilled email from password reset completion
    const urlParams = new URLSearchParams(window.location.search);
    const prefillEmail = urlParams.get('email');
    if (prefillEmail) {
        const emailInput = document.getElementById('adminEmail');
        const pwdInput = document.getElementById('adminPassword');
        if (emailInput) emailInput.value = prefillEmail;
        if (pwdInput) {
            pwdInput.value = '';
            setTimeout(() => pwdInput.focus(), 150);
        }
        if (window.history.replaceState) {
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }

    // Check existing session on page load (handles refresh without login flicker)
    try {
        const { data: { session }, error } = await window.supabaseClient.auth.getSession();

        if (error) {
            console.warn("[ADMIN DEBUG] Session error (e.g., stale refresh token):", error.message);
            // Clear stale session
            await window.supabaseClient.auth.signOut();
            showLoginScreen();
            return;
        }

        console.log("[ADMIN DEBUG] authenticated =", !!session);
        if (session) {
            // Authoritative check: verify authenticated user's actual UID against designated Admin UID
            if (!isAuthorizedAdmin(session.user)) {
                console.warn("[ADMIN AUTH] Unauthorized session detected (UID: " + session.user?.id + "). Immediate sign-out.");
                await window.supabaseClient.auth.signOut();
                showLoginScreen('Access denied. Only the authorized administrator account can access this panel.');
                return;
            }

            console.log("[ADMIN DEBUG] Authorized administrator session verified. UID:", session.user.id);
            hideAuthLoading();
            const loginScreen = document.getElementById('loginScreen');
            if (loginScreen) loginScreen.classList.add('hidden');

            const migrateBtn = document.getElementById('migrateDataBtn');
            if (migrateBtn) migrateBtn.classList.remove('hidden');

            loadData();
            const initialView = getStoredOrHashView();
            navigate(initialView, false);
        } else {
            showLoginScreen();
        }
    } catch (e) {
        console.warn("[ADMIN AUTH] Session initialization check caught exception:", e);
        showLoginScreen();
    }
    console.log("[ADMIN DEBUG] initializeAuth completed");

    // Listen for future auth state changes
    window.supabaseClient.auth.onAuthStateChange(async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
            console.log("[ADMIN DEBUG] PASSWORD_RECOVERY event received, redirecting to reset-password.html");
            window.location.href = '/admin/reset-password.html' + window.location.hash;
            return;
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
            console.log("[ADMIN DEBUG] Auth state changed to", event, "UID:", session?.user?.id);
            if (!session?.user || !isAuthorizedAdmin(session.user)) {
                console.warn("[ADMIN AUTH] Unauthorized UID detected in onAuthStateChange:", session?.user?.id);
                await window.supabaseClient.auth.signOut();
                showLoginScreen('Access denied. Unauthorized administrator account.');
                return;
            }

            console.log("[ADMIN AUTH] Authorized administrator confirmed in onAuthStateChange.");
            hideAuthLoading();
            const loginScreen = document.getElementById('loginScreen');
            if (loginScreen) loginScreen.classList.add('hidden');
            
            const migrateBtn = document.getElementById('migrateDataBtn');
            if (migrateBtn) migrateBtn.classList.remove('hidden');
            
            loadData();
            const targetView = getStoredOrHashView();
            navigate(targetView, false);
        } else if (event === 'SIGNED_OUT') {
            showLoginScreen();
            
            try {
                sessionStorage.removeItem('noor_admin_active_view');
                sessionStorage.removeItem('noor_ai_matching_state');
            } catch(e) {}

            // Hide dashboard if visible
            const sections = ['dashboardSection', 'allProfilesSection', 'settingsSection'];
            sections.forEach(id => {
                const el = document.getElementById(id);
                if (el) el.classList.add('hidden');
            });
            
            // Clean up realtime subscription
            if (realtimeSubscription) {
                window.supabaseClient.removeChannel(realtimeSubscription);
                realtimeSubscription = null;
            }
            profiles = [];
        }
    });
}

console.log("[ADMIN DEBUG] DOM ready");
initializeAuth();

const togglePwdBtn = document.getElementById('togglePasswordBtn');
if (togglePwdBtn) {
    togglePwdBtn.addEventListener('click', () => {
        const pwdInput = document.getElementById('adminPassword');
        const eyeIcon = document.getElementById('eyeIcon');
        if (!pwdInput || !eyeIcon) return;
        if (pwdInput.type === 'password') {
            pwdInput.type = 'text';
            eyeIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />`;
            togglePwdBtn.setAttribute('aria-label', 'Hide password');
        } else {
            pwdInput.type = 'password';
            eyeIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />`;
            togglePwdBtn.setAttribute('aria-label', 'Show password');
        }
    });
}

const loginFormEl = document.getElementById('loginForm');
if (loginFormEl) {
    loginFormEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    console.log("[LOGIN] submit triggered");
    
    const email = document.getElementById('adminEmail').value.trim();
    const pwd = document.getElementById('adminPassword').value;
    const btn = e.target.querySelector('button[type="submit"]');
    const origText = btn.textContent;
    const errorEl = document.getElementById('loginError');
    
    errorEl.classList.add('hidden');
    
    console.log("[LOGIN] email present:", !!email);
    console.log("[LOGIN] password present:", !!pwd);

    if (!email) {
        errorEl.textContent = 'Please enter your email address.';
        errorEl.classList.remove('hidden');
        return;
    }
    if (!pwd) {
        errorEl.textContent = 'Please enter your password.';
        errorEl.classList.remove('hidden');
        return;
    }
    
    if (!window.supabaseClient) {
        errorEl.textContent = 'Supabase client is not initialized.';
        errorEl.classList.remove('hidden');
        return;
    }
    
    btn.textContent = 'LOGGING IN...';
    btn.disabled = true;
    
    try {
        console.log("[LOGIN] calling signInWithPassword");
        const { data, error } = await window.supabaseClient.auth.signInWithPassword({ email, password: pwd });
        console.log("[LOGIN] auth response received");
        
        if (error) {
            console.log("[LOGIN] login error:", error.message);
            if (error.message.toLowerCase().includes('invalid login credentials')) {
                errorEl.textContent = 'Invalid email or password. Please check your credentials and try again.';
            } else {
                errorEl.textContent = 'Login failed: ' + error.message;
            }
            errorEl.classList.remove('hidden');
        } else {
            const user = data?.user;
            if (!isAuthorizedAdmin(user)) {
                console.warn("[LOGIN] Authentication succeeded, but UID does not match designated Admin UID:", user?.id);
                await window.supabaseClient.auth.signOut();
                errorEl.textContent = 'Access denied. You are not authorized to access the Noor-E-Nikah Admin Panel.';
                errorEl.classList.remove('hidden');
                return;
            }
            console.log("[LOGIN] login success for admin UID:", user.id);
            errorEl.classList.add('hidden');
            const loginScreen = document.getElementById('loginScreen');
            if (loginScreen) loginScreen.classList.add('hidden');
            const migrateBtn = document.getElementById('migrateDataBtn');
            if (migrateBtn) migrateBtn.classList.remove('hidden');
            loadData();
            navigate(getStoredOrHashView(), false);
        }
    } catch (err) {
        console.error("Login Error:", err);
        console.log("[LOGIN] login error:", err.message || 'Unknown error');
        errorEl.textContent = 'An unexpected error occurred: ' + (err.message || 'Unknown error');
        errorEl.classList.remove('hidden');
    } finally {
        btn.textContent = origText;
        btn.disabled = false;
    }
});
}

// Forgot Password UI toggle & submission
const forgotLink = document.getElementById('forgotPasswordLink');
const backToLoginBtn = document.getElementById('backToLoginBtn');
const loginBox = document.getElementById('loginBox');
const forgotPasswordBox = document.getElementById('forgotPasswordBox');
const forgotEmail = document.getElementById('forgotEmail');
const adminEmail = document.getElementById('adminEmail');
const forgotMsg = document.getElementById('forgotMsg');

if (forgotLink) {
    forgotLink.addEventListener('click', () => {
        if (adminEmail && adminEmail.value.trim() && forgotEmail) {
            forgotEmail.value = adminEmail.value.trim();
        }
        if (loginBox) loginBox.classList.add('hidden');
        if (forgotPasswordBox) forgotPasswordBox.classList.remove('hidden');
        if (forgotMsg) forgotMsg.classList.add('hidden');
        const loginError = document.getElementById('loginError');
        if (loginError) loginError.classList.add('hidden');
        if (forgotEmail) setTimeout(() => forgotEmail.focus(), 100);
    });
}

if (backToLoginBtn) {
    backToLoginBtn.addEventListener('click', () => {
        if (forgotPasswordBox) forgotPasswordBox.classList.add('hidden');
        if (loginBox) loginBox.classList.remove('hidden');
        if (forgotMsg) forgotMsg.classList.add('hidden');
        const loginError = document.getElementById('loginError');
        if (loginError) loginError.classList.add('hidden');
        if (adminEmail) setTimeout(() => adminEmail.focus(), 100);
    });
}

const forgotForm = document.getElementById('forgotPasswordForm');
const sendResetBtn = document.getElementById('sendResetBtn');

if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = (forgotEmail?.value || '').trim();
        if (forgotMsg) {
            forgotMsg.classList.add('hidden');
            forgotMsg.className = "px-3 py-2.5 rounded-lg text-xs leading-relaxed font-medium text-center border w-full";
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email || !emailRegex.test(email)) {
            if (forgotMsg) {
                forgotMsg.textContent = 'Please enter a valid email address.';
                forgotMsg.classList.remove('hidden');
                forgotMsg.classList.add('text-[#C9436B]', 'bg-[#FAF8F5]', 'border-[#C9436B]/20');
            }
            return;
        }

        if (!window.supabaseClient) {
            if (forgotMsg) {
                forgotMsg.textContent = 'Supabase client is not initialized.';
                forgotMsg.classList.remove('hidden');
                forgotMsg.classList.add('text-[#C9436B]', 'bg-[#FAF8F5]', 'border-[#C9436B]/20');
            }
            return;
        }

        const origText = sendResetBtn ? sendResetBtn.textContent : 'SEND RESET LINK';
        if (sendResetBtn) {
            sendResetBtn.textContent = 'SENDING LINK...';
            sendResetBtn.disabled = true;
        }

        try {
            const redirectUrl = `${window.location.origin}/admin/reset-password.html`;
            const { data, error } = await window.supabaseClient.auth.resetPasswordForEmail(email, {
                redirectTo: redirectUrl
            });

            if (error) {
                console.warn("[FORGOT PASSWORD] error:", error.message);
                const isRateLimit = error.status === 429 || error.message.toLowerCase().includes('rate limit') || error.message.toLowerCase().includes('seconds');
                if (forgotMsg) {
                    if (isRateLimit) {
                        forgotMsg.textContent = error.message;
                    } else {
                        forgotMsg.textContent = 'Unable to send reset link: ' + error.message;
                    }
                    forgotMsg.classList.remove('hidden');
                    forgotMsg.classList.add('text-[#C9436B]', 'bg-[#FAF8F5]', 'border-[#C9436B]/20');
                }
            } else {
                if (forgotMsg) {
                    forgotMsg.textContent = 'If an account exists for this email address, a password reset link will be sent. Please check your inbox and spam folder.';
                    forgotMsg.classList.remove('hidden');
                    forgotMsg.classList.add('text-wine', 'bg-[#FAF8F5]', 'border-gold/40');
                }
            }
        } catch (err) {
            console.error("[FORGOT PASSWORD] unexpected error:", err);
            if (forgotMsg) {
                forgotMsg.textContent = 'An unexpected error occurred. Please try again later.';
                forgotMsg.classList.remove('hidden');
                forgotMsg.classList.add('text-[#C9436B]', 'bg-[#FAF8F5]', 'border-[#C9436B]/20');
            }
        } finally {
            if (sendResetBtn) {
                sendResetBtn.textContent = origText;
                sendResetBtn.disabled = false;
            }
        }
    });
}

const logoutBtnEl = document.getElementById('logoutBtn');
if (logoutBtnEl) {
    logoutBtnEl.addEventListener('click', () => {
        showDialog('info', 'Logout', 'Are you sure you want to logout?', async () => {
            await window.supabaseClient.auth.signOut();
            location.reload();
        });
    });
}

// Sidebar 
function updateSidebarBadges() {
    const counts = {
        pending: profiles.filter(p => p.status === 'New').length,
        reviewed: profiles.filter(p => p.status === 'Reviewed').length,
        shortlisted: profiles.filter(p => p.status === 'Shortlisted').length,
        contacted: profiles.filter(p => p.status === 'Contacted').length,
        followup: profiles.filter(p => p.status === 'Follow Up').length,
        closed: profiles.filter(p => (p.status || '').toLowerCase() === 'closed').length,
        cancelled: profiles.filter(p => (p.status || '').toLowerCase() === 'cancelled').length,
        notes: profiles.filter(p => p.notes && p.notes.length > 0).length
    };
    
    document.querySelectorAll('.nav-link').forEach(link => {
        const target = link.getAttribute('data-target');
        if (['pending', 'reviewed', 'shortlisted', 'contacted', 'followup', 'closed', 'cancelled', 'notes'].includes(target)) {
            let badge = link.querySelector('.nav-badge');
            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'nav-badge sidebar-expanded-item bg-burg/80 border border-gold/30 px-2 py-0.5 rounded text-[10px] ml-auto font-bold text-gold-lt';
                link.appendChild(badge);
            }
            badge.innerText = counts[target] !== undefined ? counts[target] : 0;
            badge.style.display = counts[target] > 0 ? 'inline-block' : 'none';
        }
    });

    const paid99Count = profiles.filter(p => p && p.isPaid99 === true).length;
    const paid99Badge = document.getElementById('navPaid99Badge');
    if (paid99Badge) {
        paid99Badge.innerText = paid99Count;
        paid99Badge.classList.toggle('hidden', paid99Count <= 0);
    }

    const nikahPairs = (Array.isArray(window.allConfirmedPairs) ? window.allConfirmedPairs : []).filter(
        pair => String(pair.status || '').trim().toLowerCase() === 'nikah done'
    );
    const nikahPairedIds = new Set();
    nikahPairs.forEach(pair => {
        const bId = String(pair.bride_profile_id || (pair.bride && pair.bride.profile_id) || '').trim();
        const gId = String(pair.groom_profile_id || (pair.groom && pair.groom.profile_id) || '').trim();
        if (bId) nikahPairedIds.add(bId);
        if (gId) nikahPairedIds.add(gId);
    });
    const standaloneNikahCount = profiles.filter(p => {
        const st = String(p.status || '').trim().toLowerCase();
        const pid = String(p.profileId || p.profile_id || '').trim();
        return st === 'nikah done' && !nikahPairedIds.has(pid);
    }).length;
    const totalNikahBadge = nikahPairs.length + standaloneNikahCount;
    const nikahBadge = document.getElementById('navNikahDoneBadge');
    if (nikahBadge) {
        nikahBadge.innerText = totalNikahBadge;
        nikahBadge.classList.toggle('hidden', totalNikahBadge <= 0);
    }
}

document.querySelectorAll('.nav-link').forEach(l => {
    l.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(e.currentTarget.getAttribute('data-target'));
    });
});

function initSidebarController() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const mobileBtn = document.getElementById('mobileMenuBtn');
    const closeBtn = document.getElementById('sidebarCloseBtn');
    const desktopBtn = document.getElementById('desktopSidebarToggleBtn');
    const sidebarDesktopToggleBtn = document.getElementById('sidebarDesktopToggleBtn');
    const logoutBtnCollapsed = document.getElementById('logoutBtnCollapsed');

    if (!sidebar) return;

    // Load saved preference for desktop collapse: default to false (expanded original sidebar)
    let isCollapsed = false;
    try {
        const saved = localStorage.getItem('noor_admin_sidebar_collapsed');
        if (saved !== null) {
            isCollapsed = saved === 'true';
        }
    } catch(e) {}

    function applyCollapse(collapsed) {
        isCollapsed = collapsed;
        if (collapsed) {
            sidebar.classList.add('sidebar-collapsed');
            sidebar.classList.remove('sidebar-expanded');
        } else {
            sidebar.classList.remove('sidebar-collapsed');
            sidebar.classList.add('sidebar-expanded');
        }
        try {
            localStorage.setItem('noor_admin_sidebar_collapsed', collapsed ? 'true' : 'false');
        } catch(e) {}

        const collapseIcon = document.getElementById('sidebarCollapseIcon');
        if (collapseIcon) {
            collapseIcon.innerHTML = collapsed
                ? '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 5l7 7-7 7M5 5l7 7-7 7"/>'
                : '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 19l-7-7 7-7m8 14l-7-7 7-7"/>';
        }
    }

    applyCollapse(isCollapsed);

    function toggleSidebar() {
        applyCollapse(!isCollapsed);
    }

    if (desktopBtn && !desktopBtn.dataset.bound) {
        desktopBtn.dataset.bound = 'true';
        desktopBtn.addEventListener('click', toggleSidebar);
    }
    if (sidebarDesktopToggleBtn && !sidebarDesktopToggleBtn.dataset.bound) {
        sidebarDesktopToggleBtn.dataset.bound = 'true';
        sidebarDesktopToggleBtn.addEventListener('click', toggleSidebar);
    }

    function openMobileDrawer() {
        sidebar.classList.remove('-translate-x-full');
        if (overlay) overlay.classList.remove('hidden');
        document.body.classList.add('overflow-hidden');
    }

    function closeMobileDrawer() {
        sidebar.classList.add('-translate-x-full');
        if (overlay) overlay.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
    }

    if (mobileBtn && !mobileBtn.dataset.bound) {
        mobileBtn.dataset.bound = 'true';
        mobileBtn.addEventListener('click', openMobileDrawer);
    }
    if (closeBtn && !closeBtn.dataset.bound) {
        closeBtn.dataset.bound = 'true';
        closeBtn.addEventListener('click', closeMobileDrawer);
    }
    if (overlay && !overlay.dataset.bound) {
        overlay.dataset.bound = 'true';
        overlay.addEventListener('click', closeMobileDrawer);
    }

    // Auto-close mobile drawer when any nav link is clicked
    if (typeof sidebar.querySelectorAll === 'function') {
        sidebar.querySelectorAll('a').forEach(a => {
            if (!a.dataset.mobileCloseBound) {
                a.dataset.mobileCloseBound = 'true';
                a.addEventListener('click', () => {
                    if (window.innerWidth < 768) {
                        closeMobileDrawer();
                    }
                });
            }
        });
    }

    // Close mobile drawer on Escape key
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && window.innerWidth < 768) {
            if (!sidebar.classList.contains('-translate-x-full')) {
                closeMobileDrawer();
            }
        }
    });

    if (logoutBtnCollapsed && !logoutBtnCollapsed.dataset.bound) {
        logoutBtnCollapsed.dataset.bound = 'true';
        logoutBtnCollapsed.addEventListener('click', () => {
            const btn = document.getElementById('logoutBtn');
            if (btn) btn.click();
        });
    }
}
window.initSidebarController = initSidebarController;
initSidebarController();

// =========================================================================
// ADMIN NIGHT MODE / DARK MODE CONTROLLER (Admin Panel Only)
// =========================================================================
const ADMIN_THEME_STORAGE_KEY = 'noorAdminTheme';

function applyAdminTheme(theme, persist = true) {
    const isDark = theme === 'dark';
    if (document.documentElement && document.documentElement.classList) {
        document.documentElement.classList.toggle('admin-dark', isDark);
    }

    const meta = document.getElementById('adminThemeColorMeta');
    if (meta) meta.setAttribute('content', isDark ? '#0E1014' : '#FAF8F5');

    const btn = document.getElementById('themeToggleBtn');
    const moon = document.getElementById('themeToggleIconMoon');
    const sun = document.getElementById('themeToggleIconSun');
    const label = document.getElementById('themeToggleLabel');
    const labelShort = document.getElementById('themeToggleLabelShort');

    if (moon) moon.classList.toggle('hidden', isDark);
    if (sun) sun.classList.toggle('hidden', !isDark);
    if (label) label.textContent = isDark ? 'Light Mode' : 'Night Mode';
    if (labelShort) labelShort.textContent = isDark ? 'Light' : 'Night';
    if (btn) {
        const nextLabel = isDark ? 'Switch to Light Mode' : 'Switch to Night Mode';
        btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
        btn.setAttribute('aria-label', nextLabel);
        btn.setAttribute('title', nextLabel);
    }

    if (persist) {
        try {
            localStorage.setItem(ADMIN_THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
        } catch (e) {}
    }
}

function toggleAdminTheme() {
    const hasDark = !!(document.documentElement && document.documentElement.classList && document.documentElement.classList.contains('admin-dark'));
    const next = hasDark ? 'light' : 'dark';
    applyAdminTheme(next, true);
}

function initAdminTheme() {
    let isDark = !!(document.documentElement && document.documentElement.classList && document.documentElement.classList.contains('admin-dark'));
    try {
        const saved = localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
        if (saved === 'dark') isDark = true;
        else if (saved === 'light') isDark = false;
    } catch (e) {}

    applyAdminTheme(isDark ? 'dark' : 'light', false);

    const btn = document.getElementById('themeToggleBtn');
    if (btn && !btn.dataset.themeBound) {
        btn.dataset.themeBound = 'true';
        btn.addEventListener('click', toggleAdminTheme);
    }

    if (!window._adminThemeStorageBound) {
        window._adminThemeStorageBound = true;
        window.addEventListener('storage', (e) => {
            if (e.key === ADMIN_THEME_STORAGE_KEY) {
                applyAdminTheme(e.newValue === 'dark' ? 'dark' : 'light', false);
            }
        });
    }
}

window.applyAdminTheme = applyAdminTheme;
window.toggleAdminTheme = toggleAdminTheme;
window.initAdminTheme = initAdminTheme;
initAdminTheme();

initDeleteQueryModalListeners();

function navigate(view, updateHash = true) {
    const loginScreen = document.getElementById('loginScreen');
    if (loginScreen && !loginScreen.classList.contains('hidden')) {
        console.warn("[ADMIN NAVIGATE] Blocked navigation while login screen is visible.");
        return;
    }
    if (!view) view = 'dashboard';
    const prevView = currentView;
    currentView = view;
    currentPage = 1;
    if (view !== 'export' && !(prevView === 'export' && view === listType)) {
        selectedProfileIds.clear();
    }
    closeAllDropdowns();

    // Persist active view in sessionStorage
    try {
        sessionStorage.setItem('noor_admin_active_view', view);
    } catch(e) {}

    // Update browser URL hash so Back/Forward and Refresh work seamlessly
    if (updateHash && window.location.hash !== '#' + view) {
        window.history.pushState(null, '', '#' + view);
    }

    document.querySelectorAll('.page-view').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.nav-link').forEach(el => {
        el.classList.remove('active-nav-link', 'bg-burg/50', 'border-gold/10', 'text-cream');
        el.classList.add('text-cream/60', 'hover:bg-white/5');
    });
    const active = document.querySelector('.nav-link[data-target="'+view+'"]');
    if (active) {
        active.classList.remove('text-cream/60', 'hover:bg-white/5');
        active.classList.add('active-nav-link', 'bg-burg/50', 'border-gold/10', 'text-cream');
    }
    
    if (window.innerWidth < 768) {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebarOverlay');
        if (sidebar) sidebar.classList.add('-translate-x-full');
        if (overlay) overlay.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
    }
    
    if (['all', 'pending', 'reviewed', 'contacted', 'closed', 'cancelled', 'notes'].includes(view)) {
        document.getElementById('view-list').classList.remove('hidden');
        listType = view;
        renderListView();
    } else {
        if (view !== 'export') listType = 'all';
        const viewEl = document.getElementById('view-' + view);
        if (viewEl) viewEl.classList.remove('hidden');
        if (view === 'dashboard') initDashboard();
        if (view === 'matching' && typeof initMatchingView === 'function') initMatchingView();
        if (view === 'pairs' && typeof initPairsView === 'function') initPairsView();
        if (view === 'shortlisted' && typeof initShortlistedPairsView === 'function') initShortlistedPairsView();
        if (view === 'followup' && typeof initFollowupPairsView === 'function') initFollowupPairsView();
        if (view === 'followups' && typeof refreshFollowUpsView === 'function') refreshFollowUpsView();
        if (view === 'paid99' && typeof renderPaid99View === 'function') renderPaid99View();
        if (view === 'nikah-done' && typeof refreshNikahDoneView === 'function') refreshNikahDoneView();
        if (view === 'export' && typeof initExportView === 'function') initExportView();
    }
}

// Listen to browser Back/Forward navigation
window.addEventListener('hashchange', () => {
    const hashView = window.location.hash ? window.location.hash.replace('#', '').trim() : '';
    if (hashView && hashView !== currentView) {
        navigate(hashView, false);
    }
});

// Modal & Body Scroll Lock Helpers
function lockModalScroll() {
    document.body.classList.add('overflow-hidden');
}

function unlockModalScroll() {
    const openModals = [
        'profileModal', 'filterModal', 'followUpModal', 
        'deleteQueryModal', 'shareWhatsAppModal', 'tempDialog', 'changeStatusModal'
    ].some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
    });
    if (!openModals) {
        document.body.classList.remove('overflow-hidden');
    }
}

function openFilterModal() {
    populateFilters();
    lockModalScroll();
    const m = document.getElementById('filterModal');
    if (m) m.classList.remove('hidden');
}

function closeFilterModal() {
    const m = document.getElementById('filterModal');
    if (m) m.classList.add('hidden');
    unlockModalScroll();
}

function openFollowUpModal() {
    lockModalScroll();
    const m = document.getElementById('followUpModal');
    if (m) m.classList.remove('hidden');
}

function closeFollowUpModal() {
    const m = document.getElementById('followUpModal');
    if (m) m.classList.add('hidden');
    unlockModalScroll();
}

function closeShareModal() {
    const m = document.getElementById('shareWhatsAppModal');
    if (m) m.classList.add('hidden');
    unlockModalScroll();
}

// Dashboard Engine & KPI Cards
function initDashboard() {
    updateSidebarBadges();
    
    const pendingCount = profiles.filter(p => p.status === 'New').length;
    const reviewedCount = profiles.filter(p => p.status === 'Reviewed').length;
    const shortCount = profiles.filter(p => p.status === 'Shortlisted').length;
    const contactedCount = profiles.filter(p => p.status === 'Contacted').length;
    const fuCount = profiles.filter(p => p.status === 'Follow Up').length;
    const closedCount = profiles.filter(p => (p.status || '').trim().toLowerCase() === 'closed').length;
    const notesCount = profiles.filter(p => p.notes && p.notes.length > 0).length;

    // Update 8 Interactive KPI Card Numbers
    const elTotal = document.getElementById('statTotal');
    const elPending = document.getElementById('statPending');
    const elReviewed = document.getElementById('statReviewed');
    const elShort = document.getElementById('statShortlisted');
    const elContacted = document.getElementById('statContacted');
    const elFu = document.getElementById('statFollowUp');
    const elClosed = document.getElementById('statClosed');
    const elNotes = document.getElementById('statNotes');

    if (elTotal) elTotal.textContent = profiles.length;
    if (elPending) elPending.textContent = pendingCount;
    if (elReviewed) elReviewed.textContent = reviewedCount;
    if (elShort) elShort.textContent = shortCount;
    if (elContacted) elContacted.textContent = contactedCount;
    if (elFu) elFu.textContent = fuCount;
    if (elClosed) elClosed.textContent = closedCount;
    if (elNotes) elNotes.textContent = notesCount;

    // Ensure Dashboard Search Input is bound
    const searchInput = document.getElementById('dashSearchInput');
    if (searchInput && !searchInput.dataset.bound) {
        searchInput.dataset.bound = 'true';
        searchInput.addEventListener('input', () => {
            renderDashboardRecent();
        });
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                clearDashSearch();
            }
        });
    }

    renderDashboardRecent();
}

/**
 * Strict Profile ID Parser.
 * Recognizes Profile ID patterns:
 *   - "NN-2026-34", "nn-2026-34", "2026-34", "2026 34", "NN 2026 34", "NN_2026_34", "NN-2026-034"
 *   - Alphanumeric explicit IDs: "NN-GROOM-01", "NN-BRIDE-01", "NN-T-CLS"
 * Returns normalization metadata or null if not a Profile ID.
 */
function parseProfileIdQuery(query) {
    if (!query) return null;
    const q = String(query).trim().toLowerCase();
    if (!q) return null;

    // Pattern 1: [NN][- /_] 4-digit-year [- /_] serial-digits (e.g. "NN-2026-34", "2026-34", "2026 34", "NN 2026 34")
    const mNum = q.match(/^(?:nn[\s\-_/]+)?(\d{4})[\s\-_/]+(\d+)$/i);
    if (mNum) {
        return {
            type: 'numeric',
            year: mNum[1],
            serialInt: parseInt(mNum[2], 10),
            rawSerial: mNum[2],
            key: `${mNum[1]}-${parseInt(mNum[2], 10)}`
        };
    }

    // Pattern 2: Standalone serial with NN prefix (1-3 digits serial: e.g. "NN-34", "NN 34", "NN/34")
    const mSerialOnly = q.match(/^nn[\s\-_/]+(\d{1,3})$/i);
    if (mSerialOnly) {
        return {
            type: 'serial_only',
            serialInt: parseInt(mSerialOnly[1], 10),
            rawSerial: mSerialOnly[1],
            key: `serial-${parseInt(mSerialOnly[1], 10)}`
        };
    }

    // Pattern 3: Prefix only with 4-digit year (e.g. "NN-2026", "NN 2026")
    const mYearOnly = q.match(/^nn[\s\-_/]+(\d{4})$/i);
    if (mYearOnly) {
        return {
            type: 'year_prefix',
            year: mYearOnly[1],
            key: `year-${mYearOnly[1]}`
        };
    }

    // Pattern 4: Explicit "NN-" prefix followed by alphanumeric tokens (e.g. "NN-GROOM-01", "NN-BRIDE-05")
    const mAlpha = q.match(/^nn[\s\-_/]+([a-z0-9]+(?:[\s\-_/]+[a-z0-9]+)*)$/i);
    if (mAlpha) {
        return {
            type: 'alphanumeric',
            key: 'nn-' + mAlpha[1].replace(/[\s\-_/]+/g, '-').toLowerCase()
        };
    }

    return null;
}
window.parseProfileIdQuery = parseProfileIdQuery;

function checkProfileIdMatch(p, pidQuery) {
    const rawPid = String(p.profileId || p.profile_id || p['Profile ID'] || p.Profile_ID || p.id || '').trim();
    if (!rawPid) return false;

    if (pidQuery.type === 'numeric') {
        const pMatch = rawPid.match(/^(?:nn[\s\-_/]+)?(\d{4})[\s\-_/]+(\d+)$/i);
        if (pMatch) {
            const pYear = pMatch[1];
            const pSerial = parseInt(pMatch[2], 10);
            return (pYear === pidQuery.year && pSerial === pidQuery.serialInt);
        }
        return false;
    }

    if (pidQuery.type === 'serial_only') {
        // Matches NN-YYYY-34 or NN-34 with the exact serial integer
        const pMatch = rawPid.match(/^(?:nn[\s\-_/]+)?(?:\d{4}[\s\-_/]+)?(\d+)$/i);
        if (pMatch) {
            const pSerial = parseInt(pMatch[1], 10);
            return pSerial === pidQuery.serialInt;
        }
        return false;
    }

    if (pidQuery.type === 'year_prefix') {
        // Matches NN-2026 prefix against any NN-2026-X profile
        const pMatch = rawPid.match(/^(?:nn[\s\-_/]+)?(\d{4})[\s\-_/]+(\d+)$/i);
        if (pMatch) {
            return pMatch[1] === pidQuery.year;
        }
        return false;
    }

    if (pidQuery.type === 'alphanumeric') {
        const pAlpha = rawPid.match(/^nn[\s\-_/]+([a-z0-9]+(?:[\s\-_/]+[a-z0-9]+)*)$/i);
        if (pAlpha) {
            const pKey = 'nn-' + pAlpha[1].replace(/[\s\-_/]+/g, '-').toLowerCase();
            return pKey === pidQuery.key;
        }
        return rawPid.toLowerCase() === pidQuery.key;
    }

    return false;
}
window.checkProfileIdMatch = checkProfileIdMatch;

/**
 * Master multi-field, multi-token composite search engine with strict Profile ID mode.
 * Matches:
 *  - Strict Profile ID (e.g. "NN-2026-34", "2026-34", "2026 34", "NN 2026 34") -> only Profile ID field
 *  - Full Name (e.g. "Ansari Afreen")
 *  - Composite queries (e.g. "Ansari Afreen (NN-2026-50)", "Simran NN-2026-67")
 *  - Location combinations (e.g. "Hubli, Karnataka", "Hubli")
 *  - Mobile number (e.g. "9076055279", partials >= 4 digits)
 *  - Age (e.g. "22", "24")
 *  - Substring tokens, case-insensitively, stripping brackets/commas/punctuation
 */
function matchesMasterSearch(p, query) {
    if (!query) return true;
    const rawQuery = String(query).trim().toLowerCase();
    if (!rawQuery) return true;

    // 1. STRICT PROFILE ID SEARCH MODE
    // When query is recognized as a Profile ID:
    //  - Search ONLY Profile ID
    //  - Never search candidate name, age, mobile, location, notes
    //  - Never split into unrelated tokens
    //  - Never fall back to composite search when no Profile ID matches
    const pidQuery = parseProfileIdQuery(rawQuery);
    if (pidQuery) {
        return checkProfileIdMatch(p, pidQuery);
    }

    // 2. NORMAL COMPOSITE SEARCH (when input is not a Profile ID)
    // Field extractions with comprehensive fallbacks
    const name = String(p['Full Name'] || p.full_name || p.fullName || '').toLowerCase();
    const pid = String(p.profileId || p.profile_id || p['Profile ID'] || p.Profile_ID || p.id || '').toLowerCase();
    const city = String(p.City || p.city || '').toLowerCase();
    const state = String(p.State || p.state || '').toLowerCase();
    const nativePlace = String(p['Native Place'] || p.native_place || '').toLowerCase();
    const familyLocation = String(p['Family Location'] || p.family_location || '').toLowerCase();
    const occupation = String(p.Occupation || p.occupation || p.Profession || p.profession || '').toLowerCase();
    const education = String(p.Education || p.education || '').toLowerCase();
    const maritalStatus = String(p['Marital Status'] || p.marital_status || '').toLowerCase();
    const gender = String(p.Gender || p.gender || '').toLowerCase();
    const age = String(p.Age || p.age || '').toLowerCase();
    const surname = String(p['Surname / Biradari'] || p.surname_biradari || '').toLowerCase();
    const maslak = String(p.Maslak || p.maslak || p['Maslak / Religious Background'] || '').toLowerCase();
    const mobile = String(p.Mobile || p.mobile || p.contact_number || p.phone || '').toLowerCase();
    const whatsapp = String(p.WhatsApp || p.whatsapp || '').toLowerCase();
    const email = String(p['Email Address'] || p.email_address || p.email || '').toLowerCase();
    const status = String(p.status || '').toLowerCase();
    const notesStr = Array.isArray(p.notes)
        ? p.notes.map(n => (typeof n === 'string' ? n : (n.text || n.note || ''))).join(' ').toLowerCase()
        : String(p.notes || '').toLowerCase();

    // 2a. Digits-only phone search (full or partial >= 4 digits)
    const rawDigits = rawQuery.replace(/\D/g, '');
    const mobileDigits = mobile.replace(/\D/g, '');
    const whatsappDigits = whatsapp.replace(/\D/g, '');

    if (rawDigits.length >= 4) {
        if ((mobileDigits && mobileDigits.includes(rawDigits)) || (whatsappDigits && whatsappDigits.includes(rawDigits))) {
            return true;
        }
    }

    // 2b. Profile ID exact, prefix, or numeric suffix match in composite mode
    if (pid) {
        if (pid === rawQuery || pid.startsWith(rawQuery) || pid.includes(rawQuery)) return true;
        const pidParts = pid.split('-');
        const serialPart = pidParts[pidParts.length - 1];
        if (serialPart) {
            if (serialPart === rawQuery) return true;
            if (serialPart.replace(/^0+/, '') === rawQuery.replace(/^0+/, '')) return true;
        }
    }

    // 2c. Exact age match
    if (age && /^\d{1,3}$/.test(rawQuery)) {
        if (parseInt(age, 10) === parseInt(rawQuery, 10)) return true;
    }

    // 2d. Composite searchable string combining name, ID in all standard UI formats, location, etc.
    const composite = [
        name,
        pid,
        `${name} (${pid})`,
        `${name} ${pid}`,
        `${pid} - ${name}`,
        city,
        state,
        `${city}, ${state}`,
        `${city} ${state}`,
        nativePlace,
        familyLocation,
        occupation,
        education,
        maritalStatus,
        gender,
        age,
        surname,
        maslak,
        mobile,
        whatsapp,
        email,
        status,
        notesStr
    ].join(' ');

    if (composite.includes(rawQuery)) return true;

    // 2e. Tokenized multi-word search
    const tokens = rawQuery
        .replace(/[(),\-\/]/g, ' ')
        .split(/\s+/)
        .map(t => t.trim())
        .filter(t => t.length > 0);

    if (tokens.length === 0) return true;

    // Every token must match somewhere in the composite string or field fallbacks
    return tokens.every(token => {
        if (composite.includes(token)) return true;
        if (pid) {
            const parts = pid.split('-');
            const last = parts[parts.length - 1];
            if (last && (last === token || last.replace(/^0+/, '') === token.replace(/^0+/, ''))) return true;
        }
        const tDigits = token.replace(/\D/g, '');
        if (tDigits.length >= 4 && (mobileDigits.includes(tDigits) || whatsappDigits.includes(tDigits))) return true;
        return false;
    });
}
window.matchesMasterSearch = matchesMasterSearch;

function getDashboardRecentProfiles() {
    let list = [...profiles];

    // 1. Advanced Filters (Status, Payment, Gender, City, Surname, Maslak, Age range, Reg dates)
    if (activeFilters.status && activeFilters.status !== 'All') {
        const targetStatus = String(activeFilters.status).trim().toLowerCase();
        list = list.filter(p => String(p.status || '').trim().toLowerCase() === targetStatus);
    }
    if (activeFilters.payment === 'paid') {
        list = list.filter(p => p && p.isPaid99 === true);
    } else if (activeFilters.payment === 'unpaid') {
        list = list.filter(p => !p || p.isPaid99 !== true);
    }
    if (activeFilters.gender && activeFilters.gender !== 'All') {
        list = list.filter(p => p.Gender === activeFilters.gender);
    }
    if (activeFilters.city && activeFilters.city !== 'All') {
        list = list.filter(p => p.City === activeFilters.city);
    }
    if (activeFilters.surname && activeFilters.surname !== 'All') {
        list = list.filter(p => p['Surname / Biradari'] === activeFilters.surname);
    }
    if (activeFilters.maslak && activeFilters.maslak !== 'All') {
        list = list.filter(p => (p['Maslak'] === activeFilters.maslak || p['Maslak / Religious Background'] === activeFilters.maslak));
    }
    if (activeFilters.minAge) {
        list = list.filter(p => parseInt(p.Age, 10) >= parseInt(activeFilters.minAge, 10));
    }
    if (activeFilters.maxAge) {
        list = list.filter(p => parseInt(p.Age, 10) <= parseInt(activeFilters.maxAge, 10));
    }
    if (activeFilters.regFrom) {
        list = list.filter(p => p.createdAt && new Date(p.createdAt.split('T')[0]) >= new Date(activeFilters.regFrom));
    }
    if (activeFilters.regTo) {
        list = list.filter(p => p.createdAt && new Date(p.createdAt.split('T')[0]) <= new Date(activeFilters.regTo));
    }

    // 2. Multi-field Dashboard Search Query using Master Search
    const searchInput = document.getElementById('dashSearchInput');
    const query = searchInput ? searchInput.value.trim() : '';

    if (query) {
        list = list.filter(p => matchesMasterSearch(p, query));
    }

    // 3. Newest-registration-first sort order
    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    // When no search & no filter, show newest 10 records.
    // When search or filter is applied, return all matching records in newest-first order.
    const isFiltered = query.length > 0 || Object.values(activeFilters).some(v => v && v !== 'All');
    return isFiltered ? list : list.slice(0, 10);
}

function getActiveFilterEntries() {
    return Object.entries(activeFilters || {}).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '' && v !== 'All');
}

function formatActiveFilterChip(key, val) {
    const labelMap = {
        gender: 'Gender',
        status: 'Status',
        payment: 'Payment',
        city: 'City',
        surname: 'Biradari',
        maslak: 'Maslak',
        minAge: 'Min Age',
        maxAge: 'Max Age',
        regFrom: 'Reg From',
        regTo: 'Reg To'
    };
    const label = labelMap[key] || key;
    let displayVal = String(val);
    if (key === 'payment') {
        displayVal = val === 'paid' ? 'Paid ₹99' : (val === 'unpaid' ? 'Unpaid' : val);
    }
    return { label, displayVal };
}

function renderDashboardRecent() {
    const dashData = getDashboardRecentProfiles();
    const searchInput = document.getElementById('dashSearchInput');
    const query = searchInput ? searchInput.value.trim() : '';
    const activeEntries = getActiveFilterEntries();
    const hasFilter = activeEntries.length > 0;
    const isFiltered = query.length > 0 || hasFilter;

    // Search clear button visibility
    const clearBtn = document.getElementById('dashSearchClearBtn');
    if (clearBtn) {
        if (query) clearBtn.classList.remove('hidden');
        else clearBtn.classList.add('hidden');
    }

    // Filter active count badge on Dashboard Filter Button
    const filterDot = document.getElementById('dashActiveFilterDot');
    if (filterDot) {
        filterDot.textContent = String(activeEntries.length);
        filterDot.classList.toggle('hidden', !hasFilter);
        filterDot.classList.toggle('inline-flex', hasFilter);
    }

    // Results count badge
    const badge = document.getElementById('dashResultsCountBadge');
    if (badge) {
        if (isFiltered) {
            badge.textContent = `${dashData.length} match${dashData.length === 1 ? '' : 'es'}`;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    // Dashboard active filters banner
    const banner = document.getElementById('dashActiveFiltersBanner');
    if (banner) {
        if (hasFilter) {
            let pillsHtml = '<span class="text-wine/60 font-medium mr-1">Active Filters:</span>';
            activeEntries.forEach(([k, v]) => {
                const { label, displayVal } = formatActiveFilterChip(k, v);
                pillsHtml += `<span class="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-gold/30 rounded-lg text-wine font-medium"><span>${escapeHtml(label)}: <b>${escapeHtml(displayVal)}</b></span><button onclick="removeDashboardFilter('${escapeHtml(k)}')" class="text-wine/40 hover:text-wine ml-0.5" title="Remove filter">✕</button></span>`;
            });
            pillsHtml += `<button onclick="clearFilters()" class="text-wine font-bold underline ml-2 hover:opacity-80">Clear All</button>`;
            banner.innerHTML = pillsHtml;
            banner.classList.remove('hidden');
        } else {
            banner.classList.add('hidden');
            banner.innerHTML = '';
        }
    }

    // Render Desktop Table Body
    const tbody = document.getElementById('dashTableBody');
    if (tbody) {
        if (dashData.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="6" class="p-8 text-center text-wine/60 bg-[#FAF8F5]/50">
                        <div class="flex flex-col items-center justify-center gap-2">
                            <p class="font-medium text-[15px] text-wine">No matching registrations found</p>
                            <p class="text-xs text-wine/50">Try adjusting your search keywords or clearing active filters.</p>
                            ${isFiltered ? '<button onclick="clearDashAllSearchAndFilters()" class="mt-2 px-3 py-1.5 bg-wine text-white rounded-lg text-xs font-semibold hover:bg-wine/90 transition shadow-sm">Clear Search & Filters</button>' : ''}
                        </div>
                    </td>
                </tr>
            `;
        } else {
            tbody.innerHTML = dashData.map(p => {
                const idx = profiles.indexOf(p);
                return `<tr class="border-b border-gold/10 hover:bg-[#FAF8F5] transition">
                    <td class="p-4 text-[12px] text-wine/60">${p.createdAt ? p.createdAt.split('T')[0] : '—'}</td>
                    <td class="p-4"><p class="font-medium text-[14px] text-wine">${p['Full Name']|| '—'}</p><p class="text-[10px] uppercase text-wine/50">${p['Registering For']|| '—'}</p></td>
                    <td class="p-4 text-[13px] text-wine/80">${p.Gender|| '—'} / ${p.Age ? p.Age + ' yrs' : '—'}</td>
                    <td class="p-4 text-[13px] text-wine/80">${p.City|| '—'}</td>
                    <td class="p-4">${getStatusBadge(p)}</td>
                    <td class="p-4 text-right flex justify-end items-center gap-1.5">
                        <button onclick="viewProfile(${idx})" class="px-2.5 py-1.5 border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine hover:bg-wine/5 shadow-sm">View</button>
                        <button onclick="openDeleteQueryModal(${idx})" class="px-2.5 py-1.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-lg text-[10px] uppercase font-bold shadow-sm transition inline-flex items-center gap-1" title="Delete Query">
                            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                            <span>Delete</span>
                        </button>
                    </td>
                </tr>`;
            }).join('');
        }
    }

    // Render Mobile Cards
    const mobCont = document.getElementById('dashMobileCards');
    if (mobCont) {
        if (dashData.length === 0) {
            mobCont.innerHTML = `
                <div class="p-8 text-center text-wine/60">
                    <p class="font-medium text-[15px] text-wine">No matching registrations</p>
                    <p class="text-xs text-wine/50 mt-1">Try another search keyword or reset filters.</p>
                    ${isFiltered ? '<button onclick="clearDashAllSearchAndFilters()" class="mt-3 px-4 py-2 bg-wine text-white rounded-xl text-xs font-semibold hover:bg-wine/90 transition shadow-sm">Clear Search & Filters</button>' : ''}
                </div>
            `;
        } else {
            mobCont.innerHTML = dashData.map(p => {
                const idx = profiles.indexOf(p);
                return `<div class="p-4 md:p-5 border-b border-gold/10 last:border-b-0 flex flex-col gap-2.5">
                    <div class="flex justify-between items-start">
                        <div>
                            <h4 class="font-serif font-bold text-wine text-[17px] leading-tight">${p['Full Name']|| '—'}</h4>
                            <p class="text-[10px] font-bold text-wine/50 uppercase tracking-widest mt-0.5">${p.profileId || '—'}</p>
                        </div>
                        ${getStatusBadge(p)}
                    </div>
                    <div class="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-wine/70">
                        <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-gold/50"></span>${p.Gender|| '—'} • ${p.Age ? p.Age + ' yrs' : '—'}</span>
                        <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-gold/50"></span>${p.City|| '—'}</span>
                        <span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-gold/50"></span>${p.createdAt ? p.createdAt.split('T')[0] : '—'}</span>
                    </div>
                    <div class="grid grid-cols-2 gap-2 mt-1">
                        <button onclick="viewProfile(${idx})" class="py-2.5 bg-[#FAF8F5] border border-gold/20 rounded-xl text-[12px] uppercase font-bold text-wine shadow-sm active:scale-[0.98] transition">View Details</button>
                        <button onclick="openDeleteQueryModal(${idx})" class="py-2.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-xl text-[12px] uppercase font-bold shadow-sm active:scale-[0.98] transition inline-flex items-center justify-center gap-1.5">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                            <span>Delete</span>
                        </button>
                    </div>
                </div>`;
            }).join('');
        }
    }
}

function clearDashSearch() {
    const input = document.getElementById('dashSearchInput');
    if (input) {
        input.value = '';
        renderDashboardRecent();
        input.focus();
    }
}

function clearDashAllSearchAndFilters() {
    const input = document.getElementById('dashSearchInput');
    if (input) input.value = '';
    clearFilters();
}

function openDashboardFilter() {
    openFilterModal();
}

function removeDashboardFilter(key) {
    if (activeFilters[key]) {
        delete activeFilters[key];
        const inputMap = {
            gender: 'fltGender',
            status: 'fltStatus',
            payment: 'fltPaid99',
            city: 'fltCity',
            minAge: 'fltMinAge',
            maxAge: 'fltMaxAge',
            surname: 'fltSurname',
            maslak: 'fltMaslak',
            regFrom: 'fltRegFrom',
            regTo: 'fltRegTo'
        };
        const elId = inputMap[key];
        if (elId) {
            const el = document.getElementById(elId);
            if (el) {
                if (el.tagName === 'SELECT') el.value = 'All';
                else el.value = '';
            }
        }
        if (key === 'status') {
            const qEl = document.getElementById('quickListStatusFilter');
            if (qEl) qEl.value = 'All';
        }
        applyFilters();
    }
}

// Filters & Search
function injectFilterUI() {
    const filterContainer = document.querySelector('#filterModal .overflow-y-auto');
    if (!filterContainer) return;
    
    filterContainer.innerHTML = `
        <div class="space-y-4 text-sm pb-10">
            <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Gender</label>
            <select id="fltGender" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]"><option value="All">All</option><option value="Male">Male</option><option value="Female">Female</option></select></div>
            
            <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Status</label>
            <select id="fltStatus" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]"><option value="All">All</option><option value="New">New</option><option value="Reviewed">Reviewed</option><option value="Shortlisted">Shortlisted</option><option value="Contacted">Contacted</option><option value="Follow Up">Follow Up</option><option value="Closed">Closed</option><option value="Nikah Done">Nikah Done</option></select></div>

            <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Payment (Paid ₹99)</label>
            <select id="fltPaid99" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]"><option value="All">All</option><option value="paid">Paid ₹99</option><option value="unpaid">Unpaid</option></select></div>
            
            <div class="grid grid-cols-2 gap-4">
                <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Min Age</label>
                <input type="number" id="fltMinAge" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]" placeholder="Min"></div>
                <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Max Age</label>
                <input type="number" id="fltMaxAge" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]" placeholder="Max"></div>
            </div>
            
            <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">City</label>
            <select id="fltCity" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]"></select></div>
            
            <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Surname / Biradari</label>
            <select id="fltSurname" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]"></select></div>
            
            <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Maslak</label>
            <select id="fltMaslak" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]"></select></div>
            
            <div class="grid grid-cols-2 gap-4">
                <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Reg Date (From)</label>
                <input type="date" id="fltRegFrom" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]"></div>
                <div><label class="text-[10px] uppercase font-bold text-wine/50 block mb-1">Reg Date (To)</label>
                <input type="date" id="fltRegTo" class="w-full min-h-[44px] p-3 md:p-2 border rounded-xl md:rounded border-gold/30 text-[16px] md:text-sm bg-[#FAF8F5]"></div>
            </div>
        </div>
        <div class="sticky bottom-0 bg-white pt-4 pb-2 border-t mt-4 flex gap-3">
            <button onclick="clearFilters()" class="flex-1 min-h-[44px] py-3 border border-gold/30 text-wine rounded-xl text-[14px] font-bold uppercase tracking-wider bg-[#FAF8F5]">Clear</button>
            <button onclick="applyFilters()" class="flex-1 min-h-[44px] py-3 bg-wine text-white rounded-xl text-[14px] font-bold uppercase tracking-wider shadow-md">Apply</button>
        </div>
    `;
    
    // Remove the old static buttons from HTML since we made them sticky inside the scroll area
    const oldBtns = document.querySelector('#filterModal > div > div.p-4.border-t');
    if(oldBtns) oldBtns.remove();
}

function syncFilterModalInputsFromState() {
    const setVal = (id, v) => {
        const el = document.getElementById(id);
        if (!el) return;
        const target = v !== undefined && v !== null ? String(v) : (el.tagName === 'SELECT' ? 'All' : '');
        if (el.tagName === 'SELECT') {
            const hasOpt = Array.from(el.options).some(o => o.value === target);
            el.value = hasOpt ? target : 'All';
        } else {
            el.value = target;
        }
    };
    setVal('fltGender', activeFilters.gender || 'All');
    setVal('fltStatus', activeFilters.status || 'All');
    setVal('fltPaid99', activeFilters.payment || 'All');
    setVal('fltCity', activeFilters.city || 'All');
    setVal('fltSurname', activeFilters.surname || 'All');
    setVal('fltMaslak', activeFilters.maslak || 'All');
    setVal('fltMinAge', activeFilters.minAge || '');
    setVal('fltMaxAge', activeFilters.maxAge || '');
    setVal('fltRegFrom', activeFilters.regFrom || '');
    setVal('fltRegTo', activeFilters.regTo || '');
}

function populateFilters() {
    const getOptions = (key) => [...new Set(profiles.map(p=>p[key]).filter(Boolean))].sort();
    const maslakOptions = [...new Set(profiles.map(p=>p['Maslak'] || p['Maslak / Religious Background']).filter(Boolean))].sort();
    
    const cityEl = document.getElementById('fltCity');
    const surnameEl = document.getElementById('fltSurname');
    const maslakEl = document.getElementById('fltMaslak');

    if (cityEl) cityEl.innerHTML = '<option value="All">All</option>' + getOptions('City').map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (surnameEl) surnameEl.innerHTML = '<option value="All">All</option>' + getOptions('Surname / Biradari').map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (maslakEl) maslakEl.innerHTML = '<option value="All">All</option>' + maslakOptions.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    syncFilterModalInputsFromState();
}

function applyFilters() {
    activeFilters = {
        gender: document.getElementById('fltGender') ? document.getElementById('fltGender').value : 'All',
        status: document.getElementById('fltStatus') ? document.getElementById('fltStatus').value : 'All',
        payment: document.getElementById('fltPaid99') ? document.getElementById('fltPaid99').value : 'All',
        city: document.getElementById('fltCity') ? document.getElementById('fltCity').value : 'All',
        minAge: document.getElementById('fltMinAge') ? document.getElementById('fltMinAge').value : '',
        maxAge: document.getElementById('fltMaxAge') ? document.getElementById('fltMaxAge').value : '',
        surname: document.getElementById('fltSurname') ? document.getElementById('fltSurname').value : 'All',
        maslak: document.getElementById('fltMaslak') ? document.getElementById('fltMaslak').value : 'All',
        regFrom: document.getElementById('fltRegFrom') ? document.getElementById('fltRegFrom').value : '',
        regTo: document.getElementById('fltRegTo') ? document.getElementById('fltRegTo').value : ''
    };
    currentPage = 1;
    selectedProfileIds.clear();
    closeFilterModal();
    if (currentView === 'dashboard') {
        renderDashboardRecent();
    } else {
        renderListView();
    }
}
function clearFilters() {
    activeFilters = {};
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('fltGender', 'All');
    setVal('fltStatus', 'All');
    setVal('fltPaid99', 'All');
    setVal('quickListStatusFilter', 'All');
    setVal('fltCity', 'All');
    setVal('fltMinAge', '');
    setVal('fltMaxAge', '');
    setVal('fltSurname', 'All');
    setVal('fltMaslak', 'All');
    setVal('fltRegFrom', '');
    setVal('fltRegTo', '');
    currentPage = 1;
    selectedProfileIds.clear();
    applyFilters();
}

function clearListSearch() {
    const searchInput = document.getElementById('listSearchInput');
    if (searchInput) searchInput.value = '';
    const clearBtn = document.getElementById('listSearchClearBtn');
    if (clearBtn) clearBtn.classList.add('hidden');
    currentPage = 1;
    selectedProfileIds.clear();
    renderListView();
}
window.clearListSearch = clearListSearch;

function handleQuickStatusFilter(val) {
    if (!val || val === 'All') {
        activeFilters.status = 'All';
    } else {
        activeFilters.status = val;
    }
    const fltStatus = document.getElementById('fltStatus');
    if (fltStatus) fltStatus.value = activeFilters.status;

    currentPage = 1;
    selectedProfileIds.clear();
    renderListView();
}
window.handleQuickStatusFilter = handleQuickStatusFilter;

const listSearchInputEl = document.getElementById('listSearchInput');
if (listSearchInputEl) {
    listSearchInputEl.addEventListener('input', () => {
        currentPage = 1;
        selectedProfileIds.clear();
        renderListView();
    });
    listSearchInputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            clearListSearch();
        }
    });
}

// View Helpers
function getStatusBadge(p) {
    let statusHtml = '';
    const stNorm = String(p.status || '').trim().toLowerCase();
    if(p.status === 'New') statusHtml = `<span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-green-100 text-green-800 border border-green-200">New</span>`;
    else if(p.status === 'Reviewed') statusHtml = `<span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-teal-50 text-teal-800 border border-teal-200">Reviewed</span>`;
    else if(p.status === 'Shortlisted') statusHtml = `<span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-yellow-100 text-yellow-800 border border-yellow-200">Shortlisted</span>`;
    else if(p.status === 'Follow Up') {
        if(!p.followUpDate) statusHtml = `<span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">Follow Up</span>`;
        else {
            let d = new Date(p.followUpDate).setHours(0,0,0,0);
            let t = new Date().setHours(0,0,0,0);
            let fuState = d < t ? 'bg-red-50 text-red-800 border-red-200' : (d === t ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-green-50 text-green-800 border-green-200');
            let fuLabel = d < t ? 'Overdue' : (d === t ? 'Due Today' : 'Upcoming');
            statusHtml = `<div class="text-right"><span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${fuState}">${fuLabel}</span><br><span class="text-[10px] text-wine/60 mt-1 block font-medium">${p.followUpDate}</span></div>`;
        }
    }
    else if(p.status === 'Contacted') statusHtml = `<span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">Contacted</span>`;
    else if(p.status === 'Closed') statusHtml = `<span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-gray-100 text-gray-500 border border-gray-200">Closed</span>`;
    else if(stNorm === 'nikah done') statusHtml = `<span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300">Nikah Done 💍</span>`;
    else statusHtml = `<span class="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-gray-100 text-gray-800 border border-gray-200">${p.status}</span>`;

    if (p && p.isPaid99 === true) {
        return `<div class="inline-flex flex-wrap items-center justify-end gap-1">${statusHtml}<span class="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide bg-emerald-50 text-emerald-800 border border-emerald-300 whitespace-nowrap">Paid ₹99</span></div>`;
    }
    return statusHtml;
}

// Data Filter & Helper Engine
function getFilteredProfiles() {
    let filtered = [...profiles];
    
    // Module Filters
    if (listType === 'pending') filtered = filtered.filter(p => p.status === 'New');
    if (listType === 'reviewed') filtered = filtered.filter(p => p.status === 'Reviewed');
    if (listType === 'shortlisted') filtered = filtered.filter(p => p.status === 'Shortlisted');
    if (listType === 'contacted') filtered = filtered.filter(p => p.status === 'Contacted');
    if (listType === 'followup') filtered = filtered.filter(p => p.status === 'Follow Up');
    if (listType === 'closed') filtered = filtered.filter(p => (p.status || '').trim().toLowerCase() === 'closed');
    if (listType === 'cancelled') filtered = filtered.filter(p => (p.status || '').trim().toLowerCase() === 'cancelled');
    if (listType === 'notes') filtered = filtered.filter(p => p.notes && p.notes.length > 0);

    // Advanced Filters
    if (activeFilters.gender && activeFilters.gender !== 'All') filtered = filtered.filter(p => p.Gender === activeFilters.gender);
    if (activeFilters.status && activeFilters.status !== 'All') {
        const targetStatus = String(activeFilters.status).trim().toLowerCase();
        filtered = filtered.filter(p => String(p.status || '').trim().toLowerCase() === targetStatus);
    }
    if (activeFilters.payment === 'paid') {
        filtered = filtered.filter(p => p && p.isPaid99 === true);
    } else if (activeFilters.payment === 'unpaid') {
        filtered = filtered.filter(p => !p || p.isPaid99 !== true);
    }
    if (activeFilters.city && activeFilters.city !== 'All') filtered = filtered.filter(p => p.City === activeFilters.city);
    if (activeFilters.surname && activeFilters.surname !== 'All') filtered = filtered.filter(p => p['Surname / Biradari'] === activeFilters.surname);
    if (activeFilters.maslak && activeFilters.maslak !== 'All') filtered = filtered.filter(p => (p['Maslak'] === activeFilters.maslak || p['Maslak / Religious Background'] === activeFilters.maslak));
    if (activeFilters.minAge) filtered = filtered.filter(p => parseInt(p.Age) >= parseInt(activeFilters.minAge));
    if (activeFilters.maxAge) filtered = filtered.filter(p => parseInt(p.Age) <= parseInt(activeFilters.maxAge));
    if (activeFilters.regFrom) filtered = filtered.filter(p => (p.createdAt || p.created_at) && new Date((p.createdAt || p.created_at).split('T')[0]) >= new Date(activeFilters.regFrom));
    if (activeFilters.regTo) filtered = filtered.filter(p => (p.createdAt || p.created_at) && new Date((p.createdAt || p.created_at).split('T')[0]) <= new Date(activeFilters.regTo));

    // Global Search using Master Search
    const searchInput = document.getElementById('listSearchInput');
    const term = searchInput ? searchInput.value.trim() : '';
    if (term) {
        filtered = filtered.filter(p => matchesMasterSearch(p, term));
    }
    return filtered;
}

// Pagination & Selection Management
function changePage(p) {
    const filtered = getFilteredProfiles();
    const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
    if (p < 1 || p > totalPages) return;
    currentPage = p;
    renderListView();
    const listEl = document.getElementById('view-list');
    if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Three-state selection system:
// 1. UNCHECKED: No visible selectable records in filtered result set are selected.
// 2. CHECKED: All selectable records in filtered result set are selected.
// 3. INDETERMINATE: Some, but not all, selectable records in filtered result set are selected.
function handleHeaderCheckboxClick(e) {
    const filtered = getFilteredProfiles();
    if (filtered.length === 0) {
        if (e && e.target) {
            e.target.checked = false;
            e.target.indeterminate = false;
        }
        return;
    }

    const selectedInFiltered = filtered.filter(p => selectedProfileIds.has(p.id));
    const allSelected = (selectedInFiltered.length === filtered.length);

    if (allSelected) {
        // Second click -> deselect all eligible visible filtered records
        filtered.forEach(p => selectedProfileIds.delete(p.id));
    } else {
        // First click -> select all eligible visible filtered records
        filtered.forEach(p => selectedProfileIds.add(p.id));
    }

    renderListView();
}
window.handleHeaderCheckboxClick = handleHeaderCheckboxClick;

function toggleSelectPage(checked) {
    handleHeaderCheckboxClick();
}
window.toggleSelectPage = toggleSelectPage;

function selectAllFilteredProfiles() {
    const filtered = getFilteredProfiles();
    filtered.forEach(p => selectedProfileIds.add(p.id));
    renderListView();
}

function clearProfileSelection() {
    selectedProfileIds.clear();
    renderListView();
}

function toggleProfileSelection(id, checked, e) {
    if (checked) {
        selectedProfileIds.add(id);
    } else {
        selectedProfileIds.delete(id);
    }
    const evt = e || (typeof window !== 'undefined' ? window.event : null);
    if (evt && evt.target) {
        const tr = evt.target.closest('tr');
        if (tr) tr.classList.toggle('bg-[#FAF8F5]', checked);
        const card = evt.target.closest('div.bg-white');
        if (card) {
            card.classList.toggle('ring-2', checked);
            card.classList.toggle('ring-wine/20', checked);
            card.classList.toggle('bg-[#FAF8F5]/40', checked);
        }
    }
    const filtered = getFilteredProfiles();
    const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pagedProfiles = filtered.slice(startIdx, startIdx + PAGE_SIZE);
    updateSelectionUI(filtered, pagedProfiles);
}

function updateSelectionUI(filtered = getFilteredProfiles(), pagedProfiles = null) {
    if (!pagedProfiles) {
        const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
        const cur = Math.max(1, Math.min(currentPage, totalPages));
        const startIdx = (cur - 1) * PAGE_SIZE;
        pagedProfiles = filtered.slice(startIdx, startIdx + PAGE_SIZE);
    }
    const selCount = selectedProfileIds.size;
    const filteredCount = filtered.length;
    const allCount = profiles.length;

    // Dropdown counters
    const expSelCount = document.getElementById('exportSelectedCount');
    if (expSelCount) expSelCount.innerText = selCount;
    const expFltCount = document.getElementById('exportFilteredCount');
    if (expFltCount) expFltCount.innerText = filteredCount;
    const expAllCount = document.getElementById('exportAllCount');
    if (expAllCount) expAllCount.innerText = allCount;

    const shrSelCount = document.getElementById('shareSelectedCount');
    if (shrSelCount) shrSelCount.innerText = selCount;
    const shrFltCount = document.getElementById('shareFilteredCount');
    if (shrFltCount) shrFltCount.innerText = filteredCount;
    const shrAllCount = document.getElementById('shareAllCount');
    if (shrAllCount) shrAllCount.innerText = allCount;

    // Button disabled states
    const expSelBtn = document.getElementById('exportSelectedBtn');
    if (expSelBtn) expSelBtn.disabled = selCount === 0;
    const shrSelBtn = document.getElementById('shareSelectedBtn');
    if (shrSelBtn) shrSelBtn.disabled = selCount === 0;

    const expFltBtn = document.getElementById('exportFilteredBtn');
    if (expFltBtn) expFltBtn.disabled = filteredCount === 0;
    const shrFltBtn = document.getElementById('shareFilteredBtn');
    if (shrFltBtn) shrFltBtn.disabled = filteredCount === 0;

    const expAllBtn = document.getElementById('exportAllBtn');
    if (expAllBtn) expAllBtn.disabled = allCount === 0;
    const shrAllBtn = document.getElementById('shareAllBtn');
    if (shrAllBtn) shrAllBtn.disabled = allCount === 0;

    if (typeof updateExportViewCounts === 'function') updateExportViewCounts();

    // Selection Toolbar
    const toolbar = document.getElementById('selectionToolbar');
    if (toolbar) {
        if (selCount > 0) {
            toolbar.classList.remove('hidden');
            const badge = document.getElementById('selectionCountBadge');
            if (badge) badge.innerText = selCount;
            const text = document.getElementById('selectionText');
            if (text) text.innerText = selCount === 1 ? '1 Profile Selected' : `${selCount} Profiles Selected`;
        } else {
            toolbar.classList.add('hidden');
        }
    }

    // Select All Filtered Banner
    const banner = document.getElementById('selectAllFilteredBanner');
    if (banner) {
        const allPageSelected = pagedProfiles.length > 0 && pagedProfiles.every(p => selectedProfileIds.has(p.id));
        const hasMoreFiltered = filteredCount > pagedProfiles.length;
        const allFilteredSelected = filteredCount > 0 && filtered.every(p => selectedProfileIds.has(p.id));

        if (allPageSelected && hasMoreFiltered && !allFilteredSelected) {
            banner.classList.remove('hidden');
            const bText = document.getElementById('selectAllFilteredText');
            if (bText) bText.innerText = `All ${pagedProfiles.length} profiles on this page are selected.`;
            const bBtn = document.getElementById('selectAllFilteredBtn');
            if (bBtn) bBtn.innerText = `Select all ${filteredCount} filtered profiles`;
        } else {
            banner.classList.add('hidden');
        }
    }

    // Header Checkbox state: 3-state system
    const headerCb = document.getElementById('selectAllHeaderCheckbox');
    if (headerCb) {
        if (filtered.length === 0) {
            headerCb.checked = false;
            headerCb.indeterminate = false;
        } else {
            const selectedFilteredCount = filtered.filter(p => selectedProfileIds.has(p.id)).length;
            if (selectedFilteredCount === filtered.length) {
                headerCb.checked = true;
                headerCb.indeterminate = false;
            } else if (selectedFilteredCount > 0) {
                headerCb.checked = false;
                headerCb.indeterminate = true;
            } else {
                headerCb.checked = false;
                headerCb.indeterminate = false;
            }
        }
    }
}

// Dropdown UI Handlers & Responsive Clamping
function positionDropdownSafely(menuEl, buttonEl) {
    if (!menuEl || !buttonEl) return;
    
    // Clear any previous inline styles to measure natural dimensions
    menuEl.style.left = '';
    menuEl.style.right = '';
    menuEl.style.width = '';
    menuEl.style.maxWidth = '';

    const isMobile = window.innerWidth < 768;
    if (isMobile) {
        const parentRect = buttonEl.parentElement.getBoundingClientRect();
        const maxAllowedWidth = Math.min(270, window.innerWidth - 24);
        menuEl.style.width = maxAllowedWidth + 'px';
        menuEl.style.maxWidth = 'calc(100vw - 24px)';
        
        let targetViewportLeft = parentRect.right - maxAllowedWidth;
        if (targetViewportLeft < 12) {
            targetViewportLeft = 12;
        }
        if (targetViewportLeft + maxAllowedWidth > window.innerWidth - 12) {
            targetViewportLeft = window.innerWidth - 12 - maxAllowedWidth;
        }
        
        const relativeLeft = targetViewportLeft - parentRect.left;
        menuEl.style.left = relativeLeft + 'px';
        menuEl.style.right = 'auto';
    } else {
        menuEl.style.left = 'auto';
        menuEl.style.right = '0';
        menuEl.style.width = '';
        menuEl.style.maxWidth = '';
    }
}

function toggleExportDropdown(e) {
    if (e) e.stopPropagation();
    const expMenu = document.getElementById('exportDropdownMenu');
    const shrMenu = document.getElementById('shareDropdownMenu');
    const btn = document.getElementById('exportDropdownBtn');
    if (shrMenu) shrMenu.classList.add('hidden');
    if (expMenu) {
        const willOpen = expMenu.classList.contains('hidden');
        if (willOpen) {
            positionDropdownSafely(expMenu, btn);
            expMenu.classList.remove('hidden');
        } else {
            expMenu.classList.add('hidden');
        }
    }
}

function toggleShareDropdown(e) {
    if (e) e.stopPropagation();
    const expMenu = document.getElementById('exportDropdownMenu');
    const shrMenu = document.getElementById('shareDropdownMenu');
    const btn = document.getElementById('shareDropdownBtn');
    if (expMenu) expMenu.classList.add('hidden');
    if (shrMenu) {
        const willOpen = shrMenu.classList.contains('hidden');
        if (willOpen) {
            positionDropdownSafely(shrMenu, btn);
            shrMenu.classList.remove('hidden');
        } else {
            shrMenu.classList.add('hidden');
        }
    }
}

function closeAllDropdowns() {
    const expMenu = document.getElementById('exportDropdownMenu');
    const shrMenu = document.getElementById('shareDropdownMenu');
    if (expMenu) {
        expMenu.classList.add('hidden');
        expMenu.style.left = '';
        expMenu.style.right = '';
    }
    if (shrMenu) {
        shrMenu.classList.add('hidden');
        shrMenu.style.left = '';
        shrMenu.style.right = '';
    }
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('#exportDropdownBtn') && !e.target.closest('#exportDropdownMenu') &&
        !e.target.closest('#shareDropdownBtn') && !e.target.closest('#shareDropdownMenu')) {
        closeAllDropdowns();
    }
});

window.addEventListener('resize', () => {
    closeAllDropdowns();
});

// CSV Export Engine
const CSV_COLUMNS = [
    { key: 'profileId', label: 'Profile ID' },
    { key: 'status', label: 'Status' },
    { key: 'createdAtFormatted', label: 'Registration Date' },
    // Basic
    { key: 'Full Name', label: 'Full Name' },
    { key: 'Registering For', label: 'Registering For' },
    { key: 'Gender', label: 'Gender' },
    { key: 'Age', label: 'Age' },
    { key: 'Date of Birth', label: 'Date of Birth' },
    { key: 'Marital Status', label: 'Marital Status' },
    { key: 'Height', label: 'Height' },
    { key: 'Skin Colour', label: 'Skin Colour' },
    // Professional
    { key: 'Education', label: 'Education' },
    { key: 'Occupation', label: 'Occupation' },
    { key: 'Salary (₹)', label: 'Salary (₹)' },
    { key: 'City', label: 'City' },
    { key: 'State', label: 'State' },
    { key: 'Mother Tongue', label: 'Mother Tongue' },
    { key: 'Languages Known', label: 'Languages Known' },
    // Family & Religious
    { key: 'Surname / Biradari', label: 'Surname / Biradari' },
    { key: "Father's Occupation", label: "Father's Occupation" },
    { key: "Mother's Occupation", label: "Mother's Occupation" },
    { key: 'Brothers', label: 'Brothers' },
    { key: 'Sisters', label: 'Sisters' },
    { key: 'Native Place', label: 'Native Place' },
    { key: 'Family Type', label: 'Family Type' },
    { key: 'Maslak', label: 'Maslak' },
    { key: 'Religious Preference', label: 'Religious Preference' },
    // About Candidate
    { key: 'About Candidate', label: 'About Candidate' },
    // Match Preferences
    { key: 'Preferred Age Range', label: 'Preferred Age Range' },
    { key: 'Preferred Location', label: 'Preferred Location' },
    { key: 'Preferred Education', label: 'Preferred Education' },
    { key: 'Preferred Profession', label: 'Preferred Profession' },
    { key: 'Other Preferences', label: 'Other Preferences' },
    // Contact Details
    { key: 'Guardian Name', label: 'Guardian Name', isContact: true },
    { key: 'Relationship', label: 'Relationship', isContact: true },
    { key: 'Mobile', label: 'Mobile', isContact: true, isPhone: true },
    { key: 'WhatsApp', label: 'WhatsApp', isContact: true, isPhone: true },
    { key: 'Preferred Contact Time', label: 'Preferred Contact Time', isContact: true },
    { key: 'Residential Address', label: 'Residential Address', isContact: true },
    { key: 'Email Address', label: 'Email Address', isContact: true }
];

function getTodayDate() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function sanitizeFilename(name) {
    if (!name) return 'profile';
    return String(name)
        .trim()
        .toLowerCase()
        .replace(/[/\\?%*:|"<>]/g, '')
        .replace(/\s+/g, '-');
}

/**
 * Escape and normalize a CSV cell per RFC 4180 while flattening embedded line
 * breaks so Microsoft Excel never auto-expands narrow rows to 409.6pt gaps.
 */
function escapeCsvCell(val, isPhone = false) {
    if (val === undefined || val === null || val === '') return '—';
    let str = String(val)
        .replace(/\s*[\r\n]+\s*/g, ' | ')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
    if (!str) return '—';

    // Formula injection protection: prepend ' if value starts with =, +, -, @, \t, \r
    const formulaPrefixes = ['=', '+', '-', '@', '\t', '\r'];
    if (formulaPrefixes.includes(str.charAt(0))) {
        str = "'" + str;
    } else if (isPhone && /^\d+$/.test(str)) {
        str = "'" + str;
    }

    // RFC 4180 escaping
    if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
        str = '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
}

function generateCsvContent(profileList, includeContact = true) {
    let csv = '\uFEFF'; // UTF-8 BOM
    
    // Header row
    const headers = CSV_COLUMNS.map(col => `"${col.label.replace(/"/g, '""')}"`);
    csv += headers.join(',') + '\r\n';

    // Data rows
    profileList.forEach(p => {
        const row = CSV_COLUMNS.map(col => {
            if (col.isContact && !includeContact) {
                return '—';
            }
            if (col.key === 'createdAtFormatted') {
                const regDate = p.createdAt ? p.createdAt.split('T')[0] : '—';
                return escapeCsvCell(regDate);
            }
            if (col.key === 'Salary (₹)') {
                const sal = p['Salary'] !== undefined && p['Salary'] !== null && p['Salary'] !== ''
                    ? p['Salary']
                    : p['Salary (₹)'];
                const hasSal = sal !== undefined && sal !== null && sal !== '' && sal !== '—';
                return escapeCsvCell(hasSal ? formatSalary(sal) : '—');
            }
            const val = p[col.key];
            return escapeCsvCell(val, col.isPhone);
        });
        csv += row.join(',') + '\r\n';
    });

    return csv;
}

/**
 * Parse a generated CSV string strictly per RFC 4180 for pre-download integrity verification.
 */
function parseCsvStrictForValidation(csvText) {
    const hasBom = typeof csvText === 'string' && csvText.charCodeAt(0) === 0xFEFF;
    const text = hasBom ? csvText.slice(1) : String(csvText || '');
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];
        if (inQuotes) {
            if (ch === '"' && next === '"') {
                cell += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                cell += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === ',') {
                row.push(cell);
                cell = '';
            } else if (ch === '\r' && next === '\n') {
                row.push(cell);
                rows.push(row);
                row = [];
                cell = '';
                i++;
            } else if (ch === '\n' || ch === '\r') {
                row.push(cell);
                rows.push(row);
                row = [];
                cell = '';
            } else {
                cell += ch;
            }
        }
    }
    if (cell.length > 0 || row.length > 0) {
        row.push(cell);
        rows.push(row);
    }

    return {
        hasBom,
        endedInQuotes: inQuotes,
        headers: rows[0] || [],
        dataRows: rows.slice(1)
    };
}

/**
 * Validate source records and parsed CSV bytes before download/share to prevent
 * partial, duplicate, or Excel-breaking exports.
 */
function validateProfileCsvPayload(records, expectedCount, exportLabel, includeContact = true) {
    if (isDataLoading) {
        return {
            ok: false,
            title: 'Loading Profiles',
            message: 'Please wait a moment while all profiles finish loading from the database.'
        };
    }

    if (!Array.isArray(records) || records.length !== expectedCount) {
        const diagnostics = {
            exportLabel,
            expectedCount,
            sourceCount: Array.isArray(records) ? records.length : -1
        };
        console.error('[Export Validation Failed] Source count mismatch:', diagnostics);
        return {
            ok: false,
            title: 'Export Integrity Check Failed',
            message: `Export "${exportLabel}" aborted: expected ${expectedCount} records but found ${diagnostics.sourceCount}.`
        };
    }

    const expectedKeys = new Set();
    for (const r of records) {
        const key = String((r && (r.id || r.profileId)) || '').trim();
        if (!key || expectedKeys.has(key)) {
            console.error('[Export Validation Failed] Missing or duplicate record key:', { exportLabel, total: records.length });
            return {
                ok: false,
                title: 'Export Integrity Check Failed',
                message: `Export "${exportLabel}" aborted due to missing or duplicate record identifiers.`
            };
        }
        expectedKeys.add(key);
    }

    const csvContent = generateCsvContent(records, includeContact);
    const parsed = parseCsvStrictForValidation(csvContent);
    const expectedCols = CSV_COLUMNS.length;
    const malformattedRow = parsed.dataRows.findIndex(r => r.length !== expectedCols || r.some(c => c.includes('\n') || c.includes('\r')));
    const csvProfileIds = parsed.dataRows.map(r => String(r[0] || '').trim()).filter(Boolean);
    const uniqueCsvIds = new Set(csvProfileIds);

    const expectedProfileIds = new Set(records.map(r => String(r.profileId || r.id || '').trim()).filter(Boolean));
    const missingFromCsv = Array.from(expectedProfileIds).filter(id => !uniqueCsvIds.has(id));

    if (
        !parsed.hasBom ||
        parsed.endedInQuotes ||
        parsed.headers.length !== expectedCols ||
        parsed.dataRows.length !== expectedCount ||
        uniqueCsvIds.size !== expectedCount ||
        missingFromCsv.length > 0 ||
        malformattedRow !== -1
    ) {
        const diagnostics = {
            exportLabel,
            hasBom: parsed.hasBom,
            endedInQuotes: parsed.endedInQuotes,
            headers: parsed.headers.length,
            expectedCount,
            csvRows: parsed.dataRows.length,
            uniqueCsvIds: uniqueCsvIds.size,
            missingIdsCount: missingFromCsv.length,
            malformattedRow
        };
        console.error('[Export Validation Failed] CSV output failed integrity check:', diagnostics);
        return {
            ok: false,
            title: 'Export Integrity Check Failed',
            message: `Export "${exportLabel}" aborted: generated ${parsed.dataRows.length} rows instead of ${expectedCount} (${missingFromCsv.length} missing IDs).`
        };
    }

    const metrics = {
        exportLabel,
        expectedCount,
        exportedRows: parsed.dataRows.length,
        uniqueIds: uniqueCsvIds.size,
        columns: parsed.headers.length
    };
    console.info('[Export Verified]', metrics);
    return { ok: true, csvContent, metrics };
}

function downloadCsvFile(content, filename) {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportValidatedProfileCollection(records, expectedCount, exportLabel, filename, includeContact = true) {
    if (isExportInProgress) {
        console.warn('[Export] Concurrent export ignored while previous export finishes.');
        return false;
    }
    isExportInProgress = true;
    try {
        const result = validateProfileCsvPayload(records, expectedCount, exportLabel, includeContact);
        if (!result.ok) {
            showDialog('warning', result.title, result.message);
            return false;
        }
        downloadCsvFile(result.csvContent, filename);
        return true;
    } finally {
        isExportInProgress = false;
    }
}

function handleExportAction(type) {
    closeAllDropdowns();
    let exportList = [];
    let expectedCount = 0;
    let exportLabel = '';
    let filenameSuffix = '';

    if (type === 'selected') {
        expectedCount = selectedProfileIds.size;
        exportList = profiles.filter(p => selectedProfileIds.has(p.id));
        if (expectedCount === 0 || exportList.length === 0) {
            showDialog('info', 'No Profiles Selected', 'Please select at least one profile using the checkboxes to export.');
            return;
        }
        exportLabel = 'Selected Profiles';
        filenameSuffix = 'selected-profiles';
    } else if (type === 'filtered') {
        exportList = getFilteredProfiles();
        expectedCount = exportList.length;
        if (exportList.length === 0) {
            showDialog('info', 'No Filtered Profiles', 'No profiles match the active search or filters.');
            return;
        }
        exportLabel = 'Filtered Profiles';
        filenameSuffix = 'filtered-profiles';
    } else {
        exportList = [...profiles];
        expectedCount = profiles.length;
        if (exportList.length === 0) {
            showDialog('info', 'No Profiles Found', 'There are no profiles in the database to export.');
            return;
        }
        exportLabel = 'All Profiles';
        filenameSuffix = 'all-profiles';
    }

    const filename = `noor-e-nikah-${filenameSuffix}-${getTodayDate()}.csv`;
    exportValidatedProfileCollection(exportList, expectedCount, exportLabel, filename, true);
}

function exportSingleProfile(idxOrId) {
    let p = null;
    if (typeof idxOrId === 'number') {
        p = profiles[idxOrId];
    } else if (typeof idxOrId === 'string') {
        p = profiles.find(x => x.id === idxOrId || x.profileId === idxOrId);
    }
    if (!p) {
        showDialog('warning', 'Export Failed', 'Selected profile record could not be located.');
        return;
    }
    const nameStr = sanitizeFilename(p['Full Name'] || p.profileId || 'profile');
    const filename = `noor-e-nikah-profile-${nameStr}-${getTodayDate()}.csv`;
    exportValidatedProfileCollection([p], 1, `Single Profile (${p.profileId || p.id})`, filename, true);
}

// WhatsApp Sharing Engine
function sanitizeWhatsAppUrlText(text) {
    if (!text) return '';
    // Strip 4-byte SMP emoji sequences and VS16 (\uFE0F) that wa.me redirects corrupt to U+FFFD,
    // while preserving BMP typography (★, •, —, ₹) and Hindi/Urdu/Arabic scripts intact.
    return String(text)
        .replace(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*|\uFE0F/gu, '')
        .replace(/[ ]{2,}/g, ' ')
        .replace(/^[ ]+/gm, '')
        .trim();
}

function scrubEmailsFromText(val) {
    if (val === undefined || val === null) return '';
    return String(val)
        // Remove full email addresses (e.g. user@gmail.com, name.tag@domain.co.in, mailto:a@b.com)
        .replace(/(?:mailto:)?[^\s@<>(),;:"']+@[^\s@<>(),;:"']+\.[^\s@<>(),;:"']+/gi, '')
        // Remove standalone @gmail / webmail domain mentions (e.g. @gmail, @yahoo.com)
        .replace(/@[a-z0-9-]*(?:gmail|yahoo|outlook|hotmail|icloud|protonmail|rediffmail|ymail|msn|live)(?:\.[a-z0-9-]+)*/gi, '')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/^[ \t]+|[ \t]+$/gm, '')
        .trim();
}

function formatSingleProfileWhatsApp(p, includeContact = false) {
    if (!p) return '';
    const privacyOn = !includeContact;
    const hasVal = (v) => v !== undefined && v !== null && String(v).trim() !== '';
    const cleanField = (v) => {
        if (!hasVal(v)) return '';
        const str = String(v).trim();
        return privacyOn ? scrubEmailsFromText(str) : str;
    };

    const sections = [];

    // 1. Basic & Personal Details
    const basicLines = [];
    basicLines.push(`Profile ID: ${p.profileId || '—'}`);
    const nameVal = cleanField(p['Full Name'] || p.full_name);
    if (nameVal) basicLines.push(`Name: ${nameVal}`);
    const regForVal = cleanField(p['Registering For'] || p.registering_for);
    if (regForVal) basicLines.push(`Registering For: ${regForVal}`);

    const genderVal = cleanField(p.Gender || p.gender);
    const ageRaw = hasVal(p.Age) ? cleanField(p.Age) : cleanField(p.age);
    if (genderVal && ageRaw) {
        basicLines.push(`Gender / Age: ${genderVal} • ${ageRaw} yrs`);
    } else if (genderVal) {
        basicLines.push(`Gender: ${genderVal}`);
    } else if (ageRaw) {
        basicLines.push(`Age: ${ageRaw} yrs`);
    }

    const dobVal = cleanField(p['Date of Birth'] || p.date_of_birth);
    if (dobVal) basicLines.push(`Date of Birth: ${dobVal}`);
    const maritalVal = cleanField(p['Marital Status'] || p.marital_status);
    if (maritalVal) basicLines.push(`Marital Status: ${maritalVal}`);
    const heightVal = cleanField(p.Height || p.height);
    if (heightVal) basicLines.push(`Height: ${heightVal}`);
    const skinVal = cleanField(p['Skin Colour'] || p.skin_colour);
    if (skinVal) basicLines.push(`Skin Colour: ${skinVal}`);
    const tongueVal = cleanField(p['Mother Tongue'] || p.mother_tongue);
    if (tongueVal) basicLines.push(`Mother Tongue: ${tongueVal}`);
    const langVal = cleanField(p['Languages Known'] || p.languages_known);
    if (langVal) basicLines.push(`Languages Known: ${langVal}`);
    sections.push(basicLines.join('\n'));

    // 2. Education, Profession & Location
    const eduLines = [];
    const eduVal = cleanField(p.Education || p.education);
    if (eduVal) eduLines.push(`Education: ${eduVal}`);
    const occVal = cleanField(p.Occupation || p.occupation);
    if (occVal) eduLines.push(`Occupation: ${occVal}`);
    const salaryRaw = hasVal(p['Salary']) ? p['Salary'] : (hasVal(p['Salary (₹)']) ? p['Salary (₹)'] : p.salary);
    if (hasVal(salaryRaw)) {
        const formattedSalary = formatSalary(salaryRaw);
        if (formattedSalary && formattedSalary !== '—') {
            eduLines.push(`Salary: ${formattedSalary} / month`);
        }
    }
    const cityVal = cleanField(p.City || p.city);
    if (cityVal) eduLines.push(`City: ${cityVal}`);
    const stateVal = cleanField(p.State || p.state);
    if (stateVal) eduLines.push(`State: ${stateVal}`);
    if (eduLines.length > 0) {
        sections.push(`*EDUCATION & PROFESSION*\n${eduLines.join('\n')}`);
    }

    // 3. Religious & Complete Family Details
    const familyLines = [];
    const maslakVal = cleanField(p.Maslak || p['Maslak / Religious Background'] || p.maslak);
    if (maslakVal) familyLines.push(`Maslak: ${maslakVal}`);
    const relPrefVal = cleanField(p['Religious Preference'] || p['Maslak Preference'] || p.maslak_preference);
    if (relPrefVal) familyLines.push(`Religious Preference: ${relPrefVal}`);
    const surnameVal = cleanField(p['Surname / Biradari'] || p.surname_biradari);
    if (surnameVal) familyLines.push(`Surname / Biradari: ${surnameVal}`);
    const fatherOccVal = cleanField(p["Father's Occupation"] || p['Father Occupation'] || p.father_occupation);
    if (fatherOccVal) familyLines.push(`Father's Occupation: ${fatherOccVal}`);
    const motherOccVal = cleanField(p["Mother's Occupation"] || p['Mother Occupation'] || p.mother_occupation);
    if (motherOccVal) familyLines.push(`Mother's Occupation: ${motherOccVal}`);
    const brothersRaw = hasVal(p.Brothers) ? p.Brothers : p.brothers;
    const brothersVal = cleanField(brothersRaw);
    if (brothersVal) familyLines.push(`Brothers: ${brothersVal}`);
    const sistersRaw = hasVal(p.Sisters) ? p.Sisters : p.sisters;
    const sistersVal = cleanField(sistersRaw);
    if (sistersVal) familyLines.push(`Sisters: ${sistersVal}`);
    const familyTypeVal = cleanField(p['Family Type'] || p.family_type);
    if (familyTypeVal) familyLines.push(`Family Type: ${familyTypeVal}`);
    const nativeVal = cleanField(p['Native Place'] || p['Family Location'] || p.native_place || p.family_location);
    if (nativeVal) familyLines.push(`Native Place: ${nativeVal}`);
    if (familyLines.length > 0) {
        sections.push(`*RELIGIOUS & FAMILY*\n${familyLines.join('\n')}`);
    }

    // 4. About Candidate
    const aboutVal = cleanField(p['About Candidate'] || p.about_candidate);
    if (aboutVal) {
        sections.push(`*ABOUT CANDIDATE*\n${aboutVal}`);
    }

    // 5. Partner Preferences
    const prefLines = [];
    const prefAge = cleanField(p['Preferred Age Range'] || p.preferred_age_range);
    if (prefAge) prefLines.push(`Preferred Age: ${prefAge}`);
    const prefLoc = cleanField(p['Preferred Location'] || p.preferred_location);
    if (prefLoc) prefLines.push(`Preferred Location: ${prefLoc}`);
    const prefEdu = cleanField(p['Preferred Education'] || p.preferred_education);
    if (prefEdu) prefLines.push(`Preferred Education: ${prefEdu}`);
    const prefProf = cleanField(p['Preferred Profession'] || p.preferred_profession);
    if (prefProf) prefLines.push(`Preferred Profession: ${prefProf}`);
    const otherPref = cleanField(p['Other Preferences'] || p.other_preferences);
    if (otherPref) prefLines.push(`Other: ${otherPref}`);
    if (prefLines.length > 0) {
        sections.push(`*MATCH PREFERENCES*\n${prefLines.join('\n')}`);
    }

    // 6. Contact Details (Privacy Toggle hides strictly Mobile, WhatsApp & Email)
    const contactLines = [];
    const guardVal = cleanField(p['Guardian Name'] || p.guardian_name);
    const relVal = cleanField(p.Relationship || p.relationship);
    if (guardVal && relVal) {
        contactLines.push(`Guardian: ${guardVal} (${relVal})`);
    } else if (guardVal) {
        contactLines.push(`Guardian: ${guardVal}`);
    } else if (relVal) {
        contactLines.push(`Relationship: ${relVal}`);
    }
    if (includeContact) {
        const mobVal = hasVal(p.Mobile) ? String(p.Mobile).trim() : (hasVal(p.mobile) ? String(p.mobile).trim() : '');
        if (mobVal) contactLines.push(`Mobile: ${mobVal}`);
        const waVal = hasVal(p.WhatsApp) ? String(p.WhatsApp).trim() : (hasVal(p.whatsapp) ? String(p.whatsapp).trim() : '');
        if (waVal) contactLines.push(`WhatsApp: ${waVal}`);
    }
    const prefTimeVal = cleanField(p['Preferred Contact Time'] || p.preferred_contact_time);
    if (prefTimeVal) contactLines.push(`Preferred Time: ${prefTimeVal}`);
    if (includeContact) {
        const emailVal = hasVal(p['Email Address']) ? String(p['Email Address']).trim() : (hasVal(p.email) ? String(p.email).trim() : '');
        if (emailVal) contactLines.push(`Email: ${emailVal}`);
    }
    if (contactLines.length > 0) {
        sections.push(`*CONTACT DETAILS*\n${contactLines.join('\n')}`);
    }

    return `★ *NOOR-E-NIKAH MATRIMONIAL PROFILE* ★\n\n${sections.join('\n\n')}\n\nShared via Noor-E-Nikah Matrimonial Services`;
}

function formatMultiProfileWhatsApp(profileList, includeContact = false) {
    const cleanField = (v) => {
        if (v === undefined || v === null) return '';
        const str = String(v).trim();
        return !includeContact ? scrubEmailsFromText(str) : str;
    };
    let msg = `★ *NOOR-E-NIKAH MATRIMONIAL PROFILES* ★\n\n`;
    msg += `Total Profiles: ${profileList.length}\n\n`;
    msg += `*Summary List:*\n`;
    profileList.slice(0, 10).forEach((p, idx) => {
        msg += `${idx + 1}. ${cleanField(p['Full Name']) || 'Candidate'} — ${cleanField(p.Gender) || '—'}, ${p.Age ? p.Age + ' yrs' : '—'} | ${cleanField(p.City) || '—'} | ${cleanField(p.Occupation) || '—'} (ID: ${p.profileId || '—'})\n`;
    });
    if (profileList.length > 10) {
        msg += `\n... and ${profileList.length - 10} more profile(s).\n`;
    }
    msg += `\n`;
    if (includeContact) {
        msg += `[Contact Included] Mobile, WhatsApp & Email contact details are included in the shared export.\n`;
    } else {
        msg += `[Privacy Protected] Mobile, WhatsApp & Email contact details are hidden as per selection.\n`;
    }
    msg += `[CSV Export] A consolidated CSV file has been generated and downloaded to your device for easy record-keeping.\n\n`;
    msg += `Shared via Noor-E-Nikah Matrimonial Services`;
    return msg;
}

function normalizeWhatsAppPhone(raw) {
    let digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 11 && digits.startsWith('0')) {
        digits = digits.slice(1);
    }
    if (digits.length === 10) {
        return '91' + digits;
    }
    return digits;
}

function getIstDatePlusDays(days = 3) {
    const istDateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date());
    const [y, m, d] = istDateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
}

function formatShareShortDate(isoStr) {
    if (!isoStr) return 'earlier';
    try {
        const dt = new Date(isoStr);
        if (isNaN(dt.getTime())) return 'earlier';
        return dt.toLocaleDateString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: 'numeric',
            month: 'short'
        });
    } catch (e) {
        return 'earlier';
    }
}

function getRecipientPhoneFromProfile(p) {
    if (!p) return '';
    const wa = String(p.WhatsApp || p.whatsapp || '').trim();
    const mob = String(p.Mobile || p.mobile || '').trim();
    return wa || mob || '';
}

function findPriorShareForRecipient(existingShares, recipientProfileId, normalizedPhone) {
    if (!Array.isArray(existingShares) || existingShares.length === 0) return null;
    for (const s of existingShares) {
        if (s.recipient_profile_id && recipientProfileId && String(s.recipient_profile_id) === String(recipientProfileId)) {
            return s;
        }
        const sPhone = normalizeWhatsAppPhone(s.recipient_phone);
        if (normalizedPhone && sPhone && sPhone === normalizedPhone) {
            return s;
        }
    }
    return null;
}

function buildDuplicateShareBadgeHtml(priorShare) {
    if (!priorShare) return '';
    const dateText = formatShareShortDate(priorShare.sent_at);
    const statusText = escapeHtml(priorShare.status || 'Sent');
    const isRejected = String(priorShare.status || '').trim().toLowerCase() === 'rejected';
    const cls = isRejected
        ? 'bg-red-100 text-red-800 border-red-300'
        : 'bg-amber-100 text-amber-900 border-amber-300';
    return `<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full border ${cls}">Already sent on ${escapeHtml(dateText)} — Status: ${statusText}</span>`;
}

function setShareModalSingleModeVisibility(isSingle) {
    const toggleVis = (id, show) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', !show);
    };
    toggleVis('shareSingleRecipientSection', isSingle);
    toggleVis('shareSingleNotesSection', isSingle);
    toggleVis('shareSendQueueSection', isSingle);
    toggleVis('shareCopyMsgBtn', isSingle);
    const labelEl = document.getElementById('confirmShareWhatsAppLabel');
    if (labelEl) {
        labelEl.innerText = isSingle ? 'Open Generic WhatsApp' : 'Open WhatsApp';
    }
}

function getEligibleShareRecipients(sharedProfile) {
    const sharedPid = sharedProfile ? (sharedProfile.profileId || sharedProfile.profile_id || sharedProfile.id) : '';
    const sharedGender = String(sharedProfile ? (sharedProfile.Gender || sharedProfile.gender || '') : '').trim().toLowerCase();
    const expectedGender = sharedGender === 'male' ? 'female' : (sharedGender === 'female' ? 'male' : '');

    return profiles.filter(r => {
        const rPid = r.profileId || r.profile_id || r.id;
        if (sharedPid && rPid && String(rPid) === String(sharedPid)) return false;
        const rStatus = String(r.status || '').trim().toLowerCase();
        if (rStatus === 'closed' || rStatus === 'nikah done') return false;
        if (expectedGender) {
            const rGender = String(r.Gender || r.gender || '').trim().toLowerCase();
            if (rGender !== expectedGender) return false;
        }
        return true;
    });
}

function renderShareRecipientList() {
    const listEl = document.getElementById('shareRecipientList');
    if (!listEl || shareModalState.type !== 'single' || !shareModalState.profiles[0]) return;

    const sharedProfile = shareModalState.profiles[0];
    const q = (shareModalState.recipientSearch || '').trim().toLowerCase();
    const eligible = getEligibleShareRecipients(sharedProfile);

    const filtered = !q ? eligible : eligible.filter(r => {
        const name = String(r['Full Name'] || r.full_name || '').toLowerCase();
        const pid = String(r.profileId || r.profile_id || '').toLowerCase();
        const rawPhone = getRecipientPhoneFromProfile(r);
        const normPhone = normalizeWhatsAppPhone(rawPhone);
        const city = String(r.City || r.city || '').toLowerCase();
        return name.includes(q) || pid.includes(q) || rawPhone.toLowerCase().includes(q) || normPhone.includes(q) || city.includes(q);
    });

    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="p-4 text-center text-xs text-wine/60 italic">${eligible.length === 0 ? 'No active opposite-gender profiles available. Use "Send to Other / Unregistered Number" below.' : 'No matching recipients found.'}</div>`;
        return;
    }

    const queuedKeys = new Set((shareModalState.queue || []).map(item => item.queueKey));

    listEl.innerHTML = filtered.map(r => {
        const pid = String(r.profileId || r.profile_id || r.id || '');
        const name = String(r['Full Name'] || r.full_name || 'Candidate').trim();
        const age = r.Age || r.age || '';
        const city = r.City || r.city || '';
        const rawPhone = getRecipientPhoneFromProfile(r);
        const normPhone = normalizeWhatsAppPhone(rawPhone);
        const hasValidPhone = normPhone.length >= 10;
        const queueKey = 'reg:' + pid;
        const isChecked = queuedKeys.has(queueKey);
        const safeQueueKeyAttr = escapeHtml(queueKey);

        const priorShare = findPriorShareForRecipient(shareModalState.existingShares, pid, normPhone);
        const dupBadge = buildDuplicateShareBadgeHtml(priorShare);

        return `
            <label class="flex items-start gap-3 p-3 min-h-[44px] hover:bg-[#FAF8F5] transition cursor-pointer ${!hasValidPhone ? 'opacity-60' : ''}">
                <input
                    type="checkbox"
                    class="mt-1 w-5 h-5 rounded border-gold/40 text-wine accent-wine shrink-0 cursor-pointer"
                    data-share-recipient-key="${safeQueueKeyAttr}"
                    ${isChecked ? 'checked' : ''}
                    ${!hasValidPhone ? 'disabled' : ''}
                    onchange="toggleShareRecipientSelection('${pid.replace(/'/g, "\\'")}', this.checked)"
                >
                <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span class="text-sm font-semibold text-wine truncate">${escapeHtml(name)}</span>
                        <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-gold/20 text-wine border border-gold/30 shrink-0">${escapeHtml(pid)}</span>
                        ${age ? `<span class="text-[11px] text-wine/60">${escapeHtml(String(age))} yrs</span>` : ''}
                        ${city ? `<span class="text-[11px] text-wine/60">• ${escapeHtml(city)}</span>` : ''}
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 text-[11px] text-wine/70">
                        <span class="font-mono">${hasValidPhone ? '+' + escapeHtml(normPhone) : 'No WhatsApp/Mobile number'}</span>
                        ${dupBadge}
                    </div>
                </div>
            </label>
        `;
    }).join('');
}

function filterShareRecipients(query) {
    shareModalState.recipientSearch = query !== undefined && query !== null ? String(query) : '';
    renderShareRecipientList();
}

function toggleShareRecipientSelection(recipientProfileId, isSelected) {
    const pid = String(recipientProfileId || '').trim();
    const queueKey = 'reg:' + pid;
    if (!shareModalState.queue) shareModalState.queue = [];

    if (isSelected) {
        if (shareModalState.queue.some(q => q.queueKey === queueKey)) return;
        const p = profiles.find(x => String(x.profileId || x.profile_id || x.id) === pid);
        if (!p) return;
        const rawPhone = getRecipientPhoneFromProfile(p);
        const normPhone = normalizeWhatsAppPhone(rawPhone);
        if (normPhone.length < 10) {
            showDialog('warning', 'Missing Phone Number', `Candidate ${p['Full Name'] || pid} does not have a valid WhatsApp or Mobile number.`);
            renderShareRecipientList();
            return;
        }
        shareModalState.queue.push({
            queueKey,
            recipientProfileId: pid,
            name: String(p['Full Name'] || p.full_name || 'Candidate').trim(),
            phone: rawPhone,
            normalizedPhone: normPhone,
            city: p.City || p.city || '',
            age: p.Age || p.age || '',
            isExternal: false,
            state: 'pending',
            sentUrl: ''
        });
    } else {
        shareModalState.queue = shareModalState.queue.filter(q => q.queueKey !== queueKey);
    }

    renderShareSendQueue();
}

function toggleShareExternalPanel() {
    const panel = document.getElementById('shareExternalPanel');
    const chevron = document.getElementById('shareExternalChevron');
    const btn = document.getElementById('shareExternalToggleBtn');
    const errEl = document.getElementById('shareExternalError');
    if (!panel) return;

    const isHidden = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !isHidden);
    if (chevron) chevron.classList.toggle('rotate-180', isHidden);
    if (btn) btn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
    if (errEl) errEl.classList.add('hidden');
}

function addExternalShareRecipient() {
    const nameInput = document.getElementById('shareExternalName');
    const phoneInput = document.getElementById('shareExternalPhone');
    const errEl = document.getElementById('shareExternalError');

    const name = (nameInput?.value || '').trim();
    const rawPhone = (phoneInput?.value || '').trim();
    const normPhone = normalizeWhatsAppPhone(rawPhone);

    const showErr = (msg) => {
        if (errEl) {
            errEl.textContent = msg;
            errEl.classList.remove('hidden');
        }
    };

    if (!name) {
        showErr('Please enter the recipient name.');
        return;
    }
    if (!normPhone || normPhone.length < 10) {
        showErr('Please enter a valid 10-digit WhatsApp / mobile number.');
        return;
    }
    if (errEl) errEl.classList.add('hidden');

    const queueKey = 'ext:' + normPhone;
    if (!shareModalState.queue) shareModalState.queue = [];
    const existing = shareModalState.queue.find(q => q.queueKey === queueKey);
    if (existing) {
        showErr(`${existing.name} (+${normPhone}) is already in the Send Queue.`);
        return;
    }

    shareModalState.queue.push({
        queueKey,
        recipientProfileId: null,
        name,
        phone: rawPhone,
        normalizedPhone: normPhone,
        city: '',
        age: '',
        isExternal: true,
        state: 'pending',
        sentUrl: ''
    });

    if (nameInput) nameInput.value = '';
    if (phoneInput) phoneInput.value = '';

    renderShareSendQueue();
}

function removeQueuedShareRecipient(queueKey) {
    shareModalState.queue = (shareModalState.queue || []).filter(item => item.queueKey !== queueKey);
    renderShareRecipientList();
    renderShareSendQueue();
}

function renderShareSendQueue() {
    const queueEl = document.getElementById('shareSendQueueList');
    const queueBadge = document.getElementById('shareQueueCountBadge');
    const selBadge = document.getElementById('shareSelectedRecipientBadge');
    if (!queueEl) return;

    const queue = shareModalState.queue || [];
    const sentCount = queue.filter(i => i.state === 'sent').length;

    if (selBadge) {
        selBadge.innerText = `${queue.length} selected`;
    }
    if (queueBadge) {
        queueBadge.innerText = queue.length === 0 ? '0 queued' : `${sentCount}/${queue.length} sent`;
    }

    if (queue.length === 0) {
        queueEl.innerHTML = `<div class="p-3.5 rounded-xl border border-dashed border-gold/30 bg-[#FAF8F5] text-xs text-wine/60 text-center">Select one or more recipients above (or add an external number) to queue direct WhatsApp sends.</div>`;
        return;
    }

    queueEl.innerHTML = queue.map((item, idx) => {
        const priorShare = findPriorShareForRecipient(shareModalState.existingShares, item.recipientProfileId, item.normalizedPhone);
        const dupBadge = buildDuplicateShareBadgeHtml(priorShare);
        const encodedKey = encodeURIComponent(item.queueKey);
        const isSending = item.state === 'sending';
        const isSent = item.state === 'sent';

        let actionHtml = '';
        if (isSent) {
            actionHtml = `
                <div class="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end shrink-0">
                    <span class="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-initial">
                        <span>Sent ✅</span>
                    </span>
                    ${item.sentUrl ? `<a href="${escapeHtml(item.sentUrl)}" target="_blank" rel="noopener" class="min-h-[44px] px-2.5 py-2 text-[11px] font-semibold text-wine/70 hover:text-wine underline inline-flex items-center">Re-open</a>` : ''}
                </div>
            `;
        } else {
            actionHtml = `
                <div class="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                    <button
                        type="button"
                        data-queue-send="${escapeHtml(item.queueKey)}"
                        onclick="sendQueuedWhatsAppItem(decodeURIComponent('${encodedKey}'))"
                        ${isSending ? 'disabled' : ''}
                        class="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 bg-[#25D366] hover:bg-[#20ba59] disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-sm transition inline-flex items-center justify-center gap-1.5"
                    >
                        <span>${isSending ? 'Sending...' : 'Send on WhatsApp'}</span>
                    </button>
                    <button
                        type="button"
                        onclick="removeQueuedShareRecipient(decodeURIComponent('${encodedKey}'))"
                        aria-label="Remove from queue"
                        title="Remove from queue"
                        class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-gold/25 text-wine/60 hover:text-red-700 hover:bg-red-50 transition text-sm font-bold shrink-0"
                    >&times;</button>
                </div>
            `;
        }

        return `
            <div class="p-3 rounded-xl border ${isSent ? 'border-emerald-200 bg-emerald-50/40' : 'border-gold/25 bg-[#FAF8F5]'} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
                <div class="min-w-0 flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span class="text-xs font-bold text-wine/50">${idx + 1}.</span>
                        <span class="text-sm font-semibold text-wine truncate">${escapeHtml(item.name)}</span>
                        ${item.recipientProfileId
                            ? `<span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-gold/20 text-wine border border-gold/30 shrink-0">${escapeHtml(item.recipientProfileId)}</span>`
                            : `<span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200 font-semibold shrink-0">External</span>`
                        }
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 text-[11px] text-wine/70">
                        <span class="font-mono">+${escapeHtml(item.normalizedPhone)}</span>
                        ${item.city ? `<span>• ${escapeHtml(item.city)}</span>` : ''}
                        ${dupBadge}
                    </div>
                </div>
                ${actionHtml}
            </div>
        `;
    }).join('');
}

async function fetchExistingProfileShares(sharedProfileId) {
    const pid = String(sharedProfileId || '').trim();
    const sessionLogs = Array.isArray(window._sessionProfileShareLogs[pid]) ? window._sessionProfileShareLogs[pid] : [];
    let dbLogs = [];

    try {
        if (window.supabaseClient && typeof window.supabaseClient.from === 'function') {
            const { data, error } = await window.supabaseClient
                .from('profile_shares')
                .select('id, shared_profile_id, recipient_profile_id, recipient_name, recipient_phone, status, sent_at, next_follow_up_date, share_note')
                .eq('shared_profile_id', pid)
                .order('sent_at', { ascending: false });

            if (error) {
                console.warn('[WhatsApp Share] Could not fetch prior profile_shares (table may not exist yet):', error.message || error);
            } else if (Array.isArray(data)) {
                dbLogs = data;
            }
        }
    } catch (err) {
        console.warn('[WhatsApp Share] Existing shares fetch skipped:', err);
    }

    // Merge DB records and session records cleanly (deduped by id or same sent_at+phone)
    const merged = [...dbLogs];
    sessionLogs.forEach(sl => {
        const exists = merged.some(m => (m.id && sl.id && m.id === sl.id) || (m.sent_at === sl.sent_at && m.recipient_phone === sl.recipient_phone));
        if (!exists) merged.unshift(sl);
    });
    merged.sort((a, b) => new Date(b.sent_at || 0).getTime() - new Date(a.sent_at || 0).getTime());

    // Only update if modal is still showing the same profile
    const activePid = shareModalState.profiles && shareModalState.profiles[0]
        ? String(shareModalState.profiles[0].profileId || shareModalState.profiles[0].profile_id || '')
        : '';
    if (shareModalState.type === 'single' && activePid === pid) {
        shareModalState.existingShares = merged;
        shareModalState.sharesLoaded = true;
        renderShareRecipientList();
        renderShareSendQueue();
    }
}

async function sendQueuedWhatsAppItem(queueKey) {
    const item = (shareModalState.queue || []).find(q => q.queueKey === queueKey);
    const sharedProfile = shareModalState.profiles && shareModalState.profiles[0];
    if (!item || !sharedProfile || item.state === 'sending' || item.state === 'sent') return;

    const normalizedPhone = normalizeWhatsAppPhone(item.normalizedPhone || item.phone);
    if (!normalizedPhone || normalizedPhone.length < 10) {
        showDialog('warning', 'Invalid Phone Number', `Cannot send to "${item.name}" because the phone number is invalid.`);
        return;
    }

    const sharedPid = String(sharedProfile.profileId || sharedProfile.profile_id || sharedProfile.id || '');
    const includeContact = Boolean(shareModalState.includeContact);
    const rawNote = (document.getElementById('shareNoteInput')?.value || '').trim();
    const shareNote = rawNote !== '' ? rawNote : null;

    const text = formatSingleProfileWhatsApp(sharedProfile, includeContact);
    const waUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(sanitizeWhatsAppUrlText(text))}`;

    item.state = 'sending';
    renderShareSendQueue();

    const sentAtIso = new Date().toISOString();
    const nextFollowUp = getIstDatePlusDays(3);
    const localShareId = 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const logPayload = {
        shared_profile_id: sharedPid,
        recipient_profile_id: item.isExternal ? null : item.recipientProfileId,
        recipient_name: item.name,
        recipient_phone: normalizedPhone,
        privacy_contact_shared: includeContact,
        sent_at: sentAtIso,
        next_follow_up_date: nextFollowUp,
        status: 'Sent',
        share_note: shareNote
    };
    const localShareRecord = { id: localShareId, ...logPayload };

    try {
        if (window.supabaseClient && typeof window.supabaseClient.from === 'function') {
            const { data: insertedRows, error } = await window.supabaseClient
                .from('profile_shares')
                .insert([logPayload]);
            if (error) {
                console.warn('[WhatsApp Share] Failed to log profile share to Supabase:', error.message || error);
            } else if (Array.isArray(insertedRows) && insertedRows[0] && insertedRows[0].id) {
                localShareRecord.id = insertedRows[0].id;
            }
        }
    } catch (err) {
        console.warn('[WhatsApp Share] Share log exception:', err);
    }

    // Track in session, modal cache, and Step 2 tracker list for immediate live updates
    if (!Array.isArray(window._sessionProfileShareLogs[sharedPid])) {
        window._sessionProfileShareLogs[sharedPid] = [];
    }
    window._sessionProfileShareLogs[sharedPid].unshift(localShareRecord);
    if (!Array.isArray(shareModalState.existingShares)) {
        shareModalState.existingShares = [];
    }
    shareModalState.existingShares.unshift(localShareRecord);
    if (Array.isArray(allProfileShares)) {
        allProfileShares.unshift(localShareRecord);
    }

    // Open direct WhatsApp chat & mark row Sent ✅
    window.open(waUrl, '_blank');
    item.state = 'sent';
    item.sentUrl = waUrl;
    renderShareSendQueue();
    renderShareRecipientList();
    refreshFollowUpTrackerUI();
}

// ============================================================================
// STEP 2: PROFILE SHARE FOLLOW-UP TRACKER, BADGE, ALERT BANNER & HISTORY
// ============================================================================
let allProfileShares = [];
let followUpTrackerState = {
    filter: 'due_overdue', // 'due_overdue' | 'overdue' | 'due_today' | 'upcoming' | 'interested' | 'rejected' | 'all'
    search: '',
    bannerDismissed: false,
    editingShareId: null
};
window._profileHistoryActiveTab = 'shared_to';

window.getAllProfileShares = () => allProfileShares;
window.setAllProfileShares = (rows) => {
    allProfileShares = Array.isArray(rows) ? rows.map(r => ({ ...r })) : [];
    refreshFollowUpTrackerUI();
};

function getIstTodayDate() {
    return getIstDatePlusDays(0);
}

function formatShareDisplayDate(dateStr) {
    if (!dateStr) return '—';
    try {
        const s = String(dateStr).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
            const [y, m, d] = s.split('-').map(Number);
            const dt = new Date(Date.UTC(y, m - 1, d));
            return dt.toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
        }
        const dt = new Date(s);
        if (isNaN(dt.getTime())) return s;
        return dt.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        return String(dateStr);
    }
}

function classifyProfileShare(share, todayIst = getIstTodayDate()) {
    const status = String((share && share.status) || 'Sent').trim();
    const fuDate = String((share && share.next_follow_up_date) || '').slice(0, 10);

    if (status === 'Interested') {
        return { key: 'interested', label: 'Interested', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300', isDueOrOverdue: false };
    }
    if (status === 'Rejected') {
        return { key: 'rejected', label: 'Rejected', badgeClass: 'bg-gray-100 text-gray-800 border-gray-300', isDueOrOverdue: false };
    }
    if (fuDate && fuDate < todayIst) {
        return { key: 'overdue', label: 'Overdue', badgeClass: 'bg-red-100 text-red-800 border-red-300', isDueOrOverdue: true };
    }
    if (fuDate && fuDate === todayIst) {
        return { key: 'due_today', label: 'Due Today', badgeClass: 'bg-amber-100 text-amber-900 border-amber-300', isDueOrOverdue: true };
    }
    return { key: 'upcoming', label: 'Upcoming', badgeClass: 'bg-blue-100 text-blue-800 border-blue-200', isDueOrOverdue: false };
}

function getFollowUpCounts(shares = allProfileShares) {
    const todayIst = getIstTodayDate();
    const counts = {
        overdue: 0,
        dueToday: 0,
        dueAndOverdue: 0,
        upcoming: 0,
        interested: 0,
        rejected: 0,
        all: 0
    };
    if (!Array.isArray(shares)) return counts;

    shares.forEach(s => {
        counts.all++;
        const cls = classifyProfileShare(s, todayIst);
        if (cls.key === 'overdue') {
            counts.overdue++;
            counts.dueAndOverdue++;
        } else if (cls.key === 'due_today') {
            counts.dueToday++;
            counts.dueAndOverdue++;
        } else if (cls.key === 'upcoming') {
            counts.upcoming++;
        } else if (cls.key === 'interested') {
            counts.interested++;
        } else if (cls.key === 'rejected') {
            counts.rejected++;
        }
    });
    return counts;
}

function getProfileSummaryByPid(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return { index: -1, profileId: '', name: 'Unknown Profile', city: '' };
    const idx = profiles.findIndex(x => String(x.profileId || x.profile_id || x.id) === pid);
    if (idx >= 0) {
        const p = profiles[idx];
        return {
            index: idx,
            profileId: pid,
            name: String(p['Full Name'] || p.full_name || 'Candidate').trim(),
            city: p.City || p.city || ''
        };
    }
    return { index: -1, profileId: pid, name: pid, city: '' };
}

function openProfileByProfileId(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return;
    const idx = profiles.findIndex(x => String(x.profileId || x.profile_id || x.id) === pid);
    if (idx >= 0) {
        viewProfile(idx);
    } else {
        showDialog('info', 'Profile Not Found', `Profile ${pid} could not be found in the loaded records.`);
    }
}

function updateFollowUpBadgesAndBanner() {
    const counts = getFollowUpCounts(allProfileShares);

    // 1. Sidebar Red Badge
    const redBadge = document.getElementById('navFollowUpsRedBadge');
    if (redBadge) {
        redBadge.innerText = String(counts.dueAndOverdue);
        if (counts.dueAndOverdue > 0) {
            redBadge.classList.remove('hidden');
        } else {
            redBadge.classList.add('hidden');
        }
    }

    // 2. Top Alert Banner
    const banner = document.getElementById('topFollowUpAlertBanner');
    const textEl = document.getElementById('topFollowUpAlertText');
    if (banner && textEl) {
        if (counts.dueAndOverdue > 0 && !followUpTrackerState.bannerDismissed) {
            const parts = [];
            if (counts.overdue > 0) parts.push(`${counts.overdue} overdue`);
            if (counts.dueToday > 0) parts.push(`${counts.dueToday} due-today`);
            textEl.innerText = `You have ${parts.join(' and ')} follow-up${counts.dueAndOverdue === 1 ? '' : 's'}.`;
            banner.classList.remove('hidden');
        } else {
            banner.classList.add('hidden');
        }
    }

    // 3. Tracker Filter Pill Counts
    const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.innerText = String(val);
    };
    setTxt('fuCountDueOverdue', counts.dueAndOverdue);
    setTxt('fuCountOverdue', counts.overdue);
    setTxt('fuCountDueToday', counts.dueToday);
    setTxt('fuCountUpcoming', counts.upcoming);
    setTxt('fuCountInterested', counts.interested);
    setTxt('fuCountRejected', counts.rejected);
    setTxt('fuCountAll', counts.all);
}

function dismissFollowUpAlertBanner() {
    followUpTrackerState.bannerDismissed = true;
    const banner = document.getElementById('topFollowUpAlertBanner');
    if (banner) banner.classList.add('hidden');
}

function setFollowUpTrackerFilter(filterKey) {
    followUpTrackerState.filter = filterKey || 'due_overdue';
    renderFollowUpTracker();
}

function filterFollowUpTracker(searchVal) {
    followUpTrackerState.search = searchVal !== undefined && searchVal !== null ? String(searchVal) : '';
    renderFollowUpTracker();
}

function refreshFollowUpTrackerUI() {
    updateFollowUpBadgesAndBanner();
    if (currentView === 'followups') {
        renderFollowUpTracker();
    }
    const profModal = document.getElementById('profileModal');
    if (profModal && !profModal.classList.contains('hidden') && !isEditMode && activeProfileIndex !== null && profiles[activeProfileIndex]) {
        const sec = document.getElementById('profileShareHistorySection');
        if (sec) {
            sec.outerHTML = buildProfileShareHistoryHtml(profiles[activeProfileIndex]);
        }
    }
}

async function fetchAllProfileShares() {
    try {
        if (window.supabaseClient && typeof window.supabaseClient.from === 'function') {
            const tbl = window.supabaseClient.from('profile_shares');
            if (tbl && typeof tbl.select === 'function') {
                const { data, error } = await tbl
                    .select('*')
                    .order('next_follow_up_date', { ascending: true })
                    .order('sent_at', { ascending: false });
                if (error) {
                    console.warn('[Follow-Up Tracker] Could not fetch profile_shares:', error.message || error);
                } else if (Array.isArray(data)) {
                    allProfileShares = data.map(r => ({ ...r }));
                    refreshFollowUpTrackerUI();
                    return allProfileShares;
                }
            }
        }
    } catch (err) {
        console.warn('[Follow-Up Tracker] Share fetch skipped:', err);
    }
    refreshFollowUpTrackerUI();
    return allProfileShares;
}

async function refreshFollowUpsView() {
    renderFollowUpTracker();
    await fetchAllProfileShares();
}

function renderFollowUpTracker() {
    const container = document.getElementById('followUpCardsContainer');
    if (!container) return;

    const todayIst = getIstTodayDate();
    const activeFilter = followUpTrackerState.filter || 'due_overdue';
    const q = (followUpTrackerState.search || '').trim().toLowerCase();

    // Update filter pill visual states cleanly
    document.querySelectorAll('#followUpFilterBar button[data-fu-filter]').forEach(btn => {
        const fKey = btn.getAttribute('data-fu-filter');
        const isActive = fKey === activeFilter;
        btn.classList.toggle('ring-2', isActive);
        btn.classList.toggle('ring-wine', isActive);
        btn.classList.toggle('ring-offset-1', isActive);
        if (fKey === 'due_overdue') {
            btn.className = isActive
                ? 'min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition bg-wine text-cream border-wine shadow-sm'
                : 'min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition bg-[#FAF8F5] text-wine border-gold/30 hover:bg-gold/10';
        }
    });

    const filtered = (allProfileShares || []).filter(share => {
        const cls = classifyProfileShare(share, todayIst);
        if (activeFilter === 'due_overdue' && !cls.isDueOrOverdue) return false;
        if (activeFilter === 'overdue' && cls.key !== 'overdue') return false;
        if (activeFilter === 'due_today' && cls.key !== 'due_today') return false;
        if (activeFilter === 'upcoming' && cls.key !== 'upcoming') return false;
        if (activeFilter === 'interested' && cls.key !== 'interested') return false;
        if (activeFilter === 'rejected' && cls.key !== 'rejected') return false;

        if (!q) return true;
        const sharedInfo = getProfileSummaryByPid(share.shared_profile_id);
        const hay = [
            share.shared_profile_id,
            sharedInfo.name,
            share.recipient_profile_id,
            share.recipient_name,
            share.recipient_phone,
            share.share_note,
            share.status
        ].map(v => String(v || '').toLowerCase()).join(' ');
        return hay.includes(q);
    });

    // Sort by next_follow_up_date ASC then sent_at DESC
    filtered.sort((a, b) => {
        const da = String(a.next_follow_up_date || '9999-99-99');
        const db = String(b.next_follow_up_date || '9999-99-99');
        if (da !== db) return da.localeCompare(db);
        return new Date(b.sent_at || 0).getTime() - new Date(a.sent_at || 0).getTime();
    });

    if (filtered.length === 0) {
        const emptyMsgs = {
            due_overdue: 'No overdue or due-today follow-ups right now.',
            overdue: 'No overdue follow-ups.',
            due_today: 'No follow-ups due today.',
            upcoming: 'No upcoming follow-ups scheduled.',
            interested: 'No shares marked as Interested yet.',
            rejected: 'No shares marked as Rejected yet.',
            all: 'No WhatsApp profile share logs recorded yet.'
        };
        container.innerHTML = `
            <div class="bg-white border border-dashed border-gold/35 rounded-2xl p-8 sm:p-10 text-center text-wine/60 space-y-2">
                <p class="font-serif text-lg font-semibold text-wine">${emptyMsgs[activeFilter] || 'No matching follow-up records'}</p>
                <p class="text-xs text-wine/60">When you share profiles via WhatsApp from any profile card, logs automatically appear here with 3-day reminders.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = filtered.map(share => {
        const cls = classifyProfileShare(share, todayIst);
        const sharedInfo = getProfileSummaryByPid(share.shared_profile_id);
        const normPhone = normalizeWhatsAppPhone(share.recipient_phone);
        const encodedShareId = encodeURIComponent(String(share.id || ''));
        const privacyLabel = share.privacy_contact_shared ? 'Contact Shared' : 'No Contact';
        const privacyBadgeCls = share.privacy_contact_shared
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-[#FAF8F5] text-wine/70 border-gold/25';

        const sharedPid = String(share.shared_profile_id || '');
        const recPid = share.recipient_profile_id ? String(share.recipient_profile_id) : '';
        const noteText = share.share_note ? escapeHtml(share.share_note) : '—';

        return `
            <div class="bg-white border border-gold/25 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3 min-w-0">
                <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gold/15">
                    <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span class="px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${cls.badgeClass}">${escapeHtml(cls.label)}</span>
                        <span class="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-gold/15 text-wine border border-gold/30">Status: ${escapeHtml(share.status || 'Sent')}</span>
                        <span class="px-2 py-0.5 text-[10px] font-semibold rounded-full border ${privacyBadgeCls}">${privacyLabel}</span>
                    </div>
                    <span class="text-[11px] text-wine/60 font-medium">Next Follow-Up: <strong class="text-wine">${escapeHtml(formatShareDisplayDate(share.next_follow_up_date))}</strong></span>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs min-w-0">
                    <div class="space-y-2 min-w-0">
                        <div>
                            <span class="text-[10px] font-bold uppercase tracking-wider text-wine/50 block">Profile Shared</span>
                            <button type="button" onclick="openProfileByProfileId('${sharedPid.replace(/'/g, "\\'")}')" class="mt-0.5 text-left inline-flex flex-wrap items-center gap-1.5 text-sm font-semibold text-wine hover:text-burg hover:underline min-h-[32px]">
                                <span>${escapeHtml(sharedInfo.name)}</span>
                                <span class="font-mono text-[11px] px-1.5 py-0.5 rounded bg-gold/20 text-wine border border-gold/35">${escapeHtml(sharedPid)}</span>
                            </button>
                        </div>
                        <div>
                            <span class="text-[10px] font-bold uppercase tracking-wider text-wine/50 block">Sent To</span>
                            <div class="mt-0.5 flex flex-wrap items-center gap-1.5 min-w-0">
                                ${recPid
                                    ? `<button type="button" onclick="openProfileByProfileId('${recPid.replace(/'/g, "\\'")}')" class="inline-flex flex-wrap items-center gap-1.5 text-sm font-semibold text-wine hover:text-burg hover:underline min-h-[32px]">
                                        <span>${escapeHtml(share.recipient_name || 'Candidate')}</span>
                                        <span class="font-mono text-[11px] px-1.5 py-0.5 rounded bg-wine/10 text-wine border border-wine/20">${escapeHtml(recPid)}</span>
                                       </button>`
                                    : `<span class="text-sm font-semibold text-wine">${escapeHtml(share.recipient_name || 'External Contact')}</span>
                                       <span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200 font-semibold">External</span>`
                                }
                                <span class="font-mono text-[11px] text-wine/70">+${escapeHtml(normPhone)}</span>
                            </div>
                        </div>
                    </div>

                    <div class="space-y-2 min-w-0 bg-[#FAF8F5] border border-gold/15 rounded-xl p-3">
                        <div class="flex flex-wrap justify-between gap-2 text-[11px]">
                            <span class="text-wine/60">Sent Date: <strong class="text-wine">${escapeHtml(formatShareDisplayDate(share.sent_at))}</strong></span>
                            <span class="text-wine/60">Follow-Up: <strong class="text-wine">${escapeHtml(formatShareDisplayDate(share.next_follow_up_date))}</strong></span>
                        </div>
                        <div class="text-xs text-wine/85 break-words">
                            <span class="text-[10px] font-bold uppercase tracking-wider text-wine/50 block mb-0.5">Notes</span>
                            <span>${noteText}</span>
                        </div>
                    </div>
                </div>

                <div class="pt-2.5 border-t border-gold/15 flex flex-col sm:flex-row gap-2">
                    <button
                        type="button"
                        data-fu-wa="${escapeHtml(String(share.id || ''))}"
                        onclick="sendFollowUpWhatsAppReminder(decodeURIComponent('${encodedShareId}'))"
                        class="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 bg-[#25D366] hover:bg-[#20ba59] text-white rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition inline-flex items-center justify-center gap-1.5"
                    >
                        <span>WhatsApp Follow-Up</span>
                    </button>
                    <button
                        type="button"
                        data-fu-edit="${escapeHtml(String(share.id || ''))}"
                        onclick="openFollowUpUpdateModal(decodeURIComponent('${encodedShareId}'))"
                        class="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 border border-gold/35 bg-[#FAF8F5] hover:bg-gold/15 text-wine rounded-xl text-xs sm:text-sm font-semibold transition inline-flex items-center justify-center gap-1.5"
                    >
                        <span>Update Status / Reschedule</span>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function sendFollowUpWhatsAppReminder(shareId) {
    const share = (allProfileShares || []).find(s => String(s.id) === String(shareId));
    if (!share) return;

    const normPhone = normalizeWhatsAppPhone(share.recipient_phone);
    if (!normPhone || normPhone.length < 10) {
        showDialog('warning', 'Invalid Phone Number', 'This follow-up record does not have a valid WhatsApp phone number.');
        return;
    }

    const sharedInfo = getProfileSummaryByPid(share.shared_profile_id);
    const recipientName = String(share.recipient_name || 'Sahab').trim();
    const sharedPid = String(share.shared_profile_id || '').trim();
    const sharedName = sharedInfo.name || sharedPid;

    const msg = `Assalamu Alaikum ${recipientName}, humne aapko Noor-e-Nikah se profile ${sharedPid} (${sharedName}) share ki thi. Kya aap is par apna update bata sakte hain?`;
    const waUrl = `https://wa.me/${normPhone}?text=${encodeURIComponent(sanitizeWhatsAppUrlText(msg))}`;
    window.open(waUrl, '_blank');
}

function openFollowUpUpdateModal(shareId) {
    const share = (allProfileShares || []).find(s => String(s.id) === String(shareId));
    if (!share) return;

    followUpTrackerState.editingShareId = share.id;
    const sharedInfo = getProfileSummaryByPid(share.shared_profile_id);

    const subEl = document.getElementById('fuModalSubtitle');
    if (subEl) {
        subEl.innerText = `${sharedInfo.name} (${share.shared_profile_id}) → ${share.recipient_name || 'Recipient'}`;
    }

    const statusEl = document.getElementById('fuEditStatus');
    if (statusEl) statusEl.value = share.status || 'Sent';

    const dateEl = document.getElementById('fuEditDate');
    if (dateEl) dateEl.value = String(share.next_follow_up_date || getIstDatePlusDays(3)).slice(0, 10);

    const noteEl = document.getElementById('fuEditNote');
    if (noteEl) noteEl.value = share.share_note || '';

    const errEl = document.getElementById('fuEditError');
    if (errEl) {
        errEl.classList.add('hidden');
        errEl.textContent = '';
    }

    const modal = document.getElementById('followUpUpdateModal');
    if (modal) {
        lockModalScroll();
        modal.classList.remove('hidden');
    }
}

function closeFollowUpUpdateModal() {
    const modal = document.getElementById('followUpUpdateModal');
    if (modal) modal.classList.add('hidden');
    followUpTrackerState.editingShareId = null;
    unlockModalScroll();
}

function setFollowUpModalQuickDays(days) {
    const dateEl = document.getElementById('fuEditDate');
    if (!dateEl) return;
    dateEl.value = getIstDatePlusDays(Number(days) || 3);
}

async function saveFollowUpUpdate() {
    const shareId = followUpTrackerState.editingShareId;
    const share = (allProfileShares || []).find(s => String(s.id) === String(shareId));
    if (!share) {
        closeFollowUpUpdateModal();
        return;
    }

    const statusEl = document.getElementById('fuEditStatus');
    const dateEl = document.getElementById('fuEditDate');
    const noteEl = document.getElementById('fuEditNote');
    const errEl = document.getElementById('fuEditError');
    const saveBtn = document.getElementById('fuEditSaveBtn');

    const newStatus = statusEl ? statusEl.value : share.status;
    const newDate = dateEl ? String(dateEl.value || '').trim() : share.next_follow_up_date;
    const rawNote = noteEl ? noteEl.value.trim() : '';
    const newNote = rawNote !== '' ? rawNote : null;

    if (!['Sent', 'Follow-Up', 'Interested', 'Rejected'].includes(newStatus)) {
        if (errEl) {
            errEl.textContent = 'Invalid status selected.';
            errEl.classList.remove('hidden');
        }
        return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
        if (errEl) {
            errEl.textContent = 'Please pick a valid Next Follow-Up Date.';
            errEl.classList.remove('hidden');
        }
        return;
    }

    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerText = 'Saving...';
    }

    const updatePayload = {
        status: newStatus,
        next_follow_up_date: newDate,
        share_note: newNote
    };

    try {
        if (window.supabaseClient && typeof window.supabaseClient.from === 'function') {
            const tbl = window.supabaseClient.from('profile_shares');
            if (tbl && typeof tbl.update === 'function') {
                let res;
                if (String(share.id).startsWith('local-')) {
                    res = await tbl.update(updatePayload)
                        .eq('shared_profile_id', share.shared_profile_id)
                        .eq('recipient_phone', share.recipient_phone)
                        .eq('sent_at', share.sent_at);
                } else {
                    res = await tbl.update(updatePayload).eq('id', share.id);
                }
                if (res && res.error) {
                    throw new Error(res.error.message || 'Database update failed');
                }
            }
        }

        // Update in-memory caches cleanly
        share.status = newStatus;
        share.next_follow_up_date = newDate;
        share.share_note = newNote;
        share.updated_at = new Date().toISOString();

        const sharedPid = String(share.shared_profile_id || '');
        if (Array.isArray(window._sessionProfileShareLogs[sharedPid])) {
            window._sessionProfileShareLogs[sharedPid].forEach(s => {
                if (String(s.id) === String(share.id) || (s.recipient_phone === share.recipient_phone && s.sent_at === share.sent_at)) {
                    s.status = newStatus;
                    s.next_follow_up_date = newDate;
                    s.share_note = newNote;
                }
            });
        }
        if (Array.isArray(shareModalState.existingShares)) {
            shareModalState.existingShares.forEach(s => {
                if (String(s.id) === String(share.id) || (s.recipient_phone === share.recipient_phone && s.sent_at === share.sent_at)) {
                    s.status = newStatus;
                    s.next_follow_up_date = newDate;
                    s.share_note = newNote;
                }
            });
        }

        closeFollowUpUpdateModal();
        refreshFollowUpTrackerUI();
    } catch (err) {
        console.error('[Follow-Up Tracker] Save update error:', err);
        if (errEl) {
            errEl.textContent = err.message || 'Failed to save follow-up update.';
            errEl.classList.remove('hidden');
        }
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerText = 'Save Update';
        }
    }
}

function setProfileShareHistoryTab(tabName) {
    window._profileHistoryActiveTab = (tabName === 'received') ? 'received' : 'shared_to';
    if (activeProfileIndex !== null && profiles[activeProfileIndex]) {
        const sec = document.getElementById('profileShareHistorySection');
        if (sec) {
            sec.outerHTML = buildProfileShareHistoryHtml(profiles[activeProfileIndex]);
        }
    }
}

function buildProfileShareHistoryHtml(p) {
    const pid = String(p.profileId || p.profile_id || p.id || '');
    const todayIst = getIstTodayDate();
    const sharedToList = (allProfileShares || []).filter(s => String(s.shared_profile_id || '') === pid);
    const receivedList = (allProfileShares || []).filter(s => s.recipient_profile_id && String(s.recipient_profile_id) === pid);
    const activeTab = window._profileHistoryActiveTab === 'received' ? 'received' : 'shared_to';

    const rows = activeTab === 'shared_to' ? sharedToList : receivedList;
    let bodyHtml = '';

    if (rows.length === 0) {
        const emptyText = activeTab === 'shared_to' ? 'Not shared with anyone yet.' : 'No profiles received yet.';
        bodyHtml = `<div class="p-5 text-sm text-wine/55 italic text-center">${emptyText}</div>`;
    } else {
        bodyHtml = rows.map(share => {
            const cls = classifyProfileShare(share, todayIst);
            const encodedId = encodeURIComponent(String(share.id || ''));
            const isSharedTo = activeTab === 'shared_to';
            const otherPid = isSharedTo ? (share.recipient_profile_id || '') : (share.shared_profile_id || '');
            const otherName = isSharedTo
                ? (share.recipient_name || 'External Contact')
                : (getProfileSummaryByPid(share.shared_profile_id).name || share.shared_profile_id);

            return `
                <div class="p-4 border-b border-gold/10 last:border-b-0 hover:bg-[#FAF8F5] transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
                    <div class="min-w-0 space-y-1">
                        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                            ${otherPid
                                ? `<button type="button" onclick="openProfileByProfileId('${String(otherPid).replace(/'/g, "\\'")}')" class="inline-flex flex-wrap items-center gap-1.5 font-semibold text-sm text-wine hover:text-burg hover:underline">
                                    <span>${escapeHtml(otherName)}</span>
                                    <span class="font-mono text-[11px] px-1.5 py-0.5 rounded bg-gold/20 text-wine border border-gold/30">${escapeHtml(otherPid)}</span>
                                   </button>`
                                : `<span class="font-semibold text-sm text-wine">${escapeHtml(otherName)}</span>
                                   <span class="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200 font-semibold">External (${escapeHtml(share.recipient_phone || '')})</span>`
                            }
                            <span class="px-2 py-0.5 text-[10px] font-bold rounded-full border ${cls.badgeClass}">${escapeHtml(cls.label)}</span>
                            <span class="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-wine/5 text-wine border border-gold/25">${escapeHtml(share.status || 'Sent')}</span>
                        </div>
                        <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-wine/65">
                            <span>Sent: <strong class="text-wine">${escapeHtml(formatShareDisplayDate(share.sent_at))}</strong></span>
                            <span>Next Follow-Up: <strong class="text-wine">${escapeHtml(formatShareDisplayDate(share.next_follow_up_date))}</strong></span>
                        </div>
                        ${share.share_note ? `<div class="text-xs text-wine/80 break-words"><span class="font-semibold text-wine/60">Notes:</span> ${escapeHtml(share.share_note)}</div>` : ''}
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" onclick="openFollowUpUpdateModal(decodeURIComponent('${encodedId}'))" class="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl border border-gold/30 bg-white hover:bg-gold/10 text-xs font-semibold text-wine transition w-full sm:w-auto">
                            Update
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }

    return `
        <div id="profileShareHistorySection" class="mb-8">
            <h4 class="font-serif text-sm text-wine/60 font-bold tracking-widest mb-3 border-b border-gold/20 pb-2 uppercase">SHARE HISTORY</h4>
            <div class="flex flex-wrap gap-2 mb-3">
                <button type="button" data-history-tab="shared_to" onclick="setProfileShareHistoryTab('shared_to')" class="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border transition ${activeTab === 'shared_to' ? 'bg-wine text-cream border-wine shadow-sm' : 'bg-[#FAF8F5] text-wine border-gold/30 hover:bg-gold/10'}">
                    Shared To (${sharedToList.length})
                </button>
                <button type="button" data-history-tab="received" onclick="setProfileShareHistoryTab('received')" class="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold border transition ${activeTab === 'received' ? 'bg-wine text-cream border-wine shadow-sm' : 'bg-[#FAF8F5] text-wine border-gold/30 hover:bg-gold/10'}">
                    Received Profiles (${receivedList.length})
                </button>
            </div>
            <div class="bg-white border border-gold/15 rounded-xl shadow-sm overflow-hidden">
                ${bodyHtml}
            </div>
        </div>
    `;
}

window.openProfileByProfileId = openProfileByProfileId;
window.setFollowUpTrackerFilter = setFollowUpTrackerFilter;
window.filterFollowUpTracker = filterFollowUpTracker;
window.dismissFollowUpAlertBanner = dismissFollowUpAlertBanner;
window.refreshFollowUpsView = refreshFollowUpsView;
window.fetchAllProfileShares = fetchAllProfileShares;
window.renderFollowUpTracker = renderFollowUpTracker;
window.sendFollowUpWhatsAppReminder = sendFollowUpWhatsAppReminder;
window.openFollowUpUpdateModal = openFollowUpUpdateModal;
window.closeFollowUpUpdateModal = closeFollowUpUpdateModal;
window.setFollowUpModalQuickDays = setFollowUpModalQuickDays;
window.saveFollowUpUpdate = saveFollowUpUpdate;
window.setProfileShareHistoryTab = setProfileShareHistoryTab;
window.classifyProfileShare = classifyProfileShare;
window.getFollowUpCounts = getFollowUpCounts;
window.getIstTodayDate = getIstTodayDate;

async function copyShareWhatsAppMessage() {
    if (!shareModalState.profiles || shareModalState.profiles.length === 0) return;
    const text = shareModalState.type === 'single'
        ? formatSingleProfileWhatsApp(shareModalState.profiles[0], shareModalState.includeContact)
        : formatMultiProfileWhatsApp(shareModalState.profiles, shareModalState.includeContact);

    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
        } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        }
        const btn = document.getElementById('shareCopyMsgBtn');
        if (btn) {
            const orig = btn.innerHTML;
            btn.innerHTML = '<span>Copied ✅</span>';
            setTimeout(() => { btn.innerHTML = orig; }, 1800);
        }
    } catch (e) {
        showDialog('warning', 'Copy Failed', 'Could not copy message to clipboard automatically.');
    }
}

window.normalizeWhatsAppPhone = normalizeWhatsAppPhone;
window.getIstDatePlusDays = getIstDatePlusDays;
window.filterShareRecipients = filterShareRecipients;
window.toggleShareRecipientSelection = toggleShareRecipientSelection;
window.toggleShareExternalPanel = toggleShareExternalPanel;
window.addExternalShareRecipient = addExternalShareRecipient;
window.removeQueuedShareRecipient = removeQueuedShareRecipient;
window.sendQueuedWhatsAppItem = sendQueuedWhatsAppItem;
window.copyShareWhatsAppMessage = copyShareWhatsAppMessage;
window.fetchExistingProfileShares = fetchExistingProfileShares;

function openShareSingleProfile(idxOrId) {
    let p = null;
    if (typeof idxOrId === 'number') {
        p = profiles[idxOrId];
    } else if (typeof idxOrId === 'string') {
        p = profiles.find(x => x.id === idxOrId || x.profileId === idxOrId);
    }
    if (!p) return;

    const sharedPid = String(p.profileId || p.profile_id || p.id || '');
    const sessionLogs = Array.isArray(window._sessionProfileShareLogs[sharedPid]) ? [...window._sessionProfileShareLogs[sharedPid]] : [];
    const genderLower = String(p.Gender || p.gender || '').trim().toLowerCase();
    const targetLabel = genderLower === 'male' ? 'Female Candidates' : (genderLower === 'female' ? 'Male Candidates' : 'All Active Candidates');

    shareModalState = {
        type: 'single',
        profiles: [p],
        includeContact: false,
        queue: [],
        existingShares: sessionLogs,
        recipientSearch: '',
        sharesLoaded: false
    };
    window.shareModalState = shareModalState;

    const toggle = document.getElementById('shareContactToggle');
    if (toggle) toggle.checked = false;
    const searchEl = document.getElementById('shareRecipientSearch');
    if (searchEl) searchEl.value = '';
    const noteEl = document.getElementById('shareNoteInput');
    if (noteEl) noteEl.value = '';
    const extPanel = document.getElementById('shareExternalPanel');
    if (extPanel) extPanel.classList.add('hidden');
    const extChevron = document.getElementById('shareExternalChevron');
    if (extChevron) extChevron.classList.remove('rotate-180');
    const extErr = document.getElementById('shareExternalError');
    if (extErr) extErr.classList.add('hidden');
    const genderBadge = document.getElementById('shareRecipientGenderBadge');
    if (genderBadge) genderBadge.innerText = targetLabel;

    setShareModalSingleModeVisibility(true);

    document.getElementById('shareModalTitle').innerText = 'Share Profile on WhatsApp';
    document.getElementById('shareModalSubtitle').innerText = `${p['Full Name'] || 'Candidate'} (${p.profileId})`;
    document.getElementById('shareProfileCountBadge').innerText = '1 profile';
    document.getElementById('shareMultiNotice').classList.add('hidden');
    document.getElementById('sharePreviewText').innerText = formatSingleProfileWhatsApp(p, false);

    renderShareRecipientList();
    renderShareSendQueue();

    lockModalScroll();
    document.getElementById('shareWhatsAppModal').classList.remove('hidden');

    // Fetch existing shares from public.profile_shares asynchronously for instant duplicate detection
    fetchExistingProfileShares(sharedPid);
}

function handleShareAction(type) {
    closeAllDropdowns();
    let shareList = [];

    if (type === 'selected') {
        shareList = profiles.filter(p => selectedProfileIds.has(p.id));
        if (shareList.length === 0) {
            showDialog('info', 'No Profiles Selected', 'Please select at least one profile using the checkboxes to share.');
            return;
        }
    } else if (type === 'filtered') {
        shareList = getFilteredProfiles();
        if (shareList.length === 0) {
            showDialog('info', 'No Filtered Profiles', 'No profiles match the active search or filters.');
            return;
        }
    } else {
        shareList = [...profiles];
        if (shareList.length === 0) {
            showDialog('info', 'No Profiles Found', 'There are no profiles in the database to share.');
            return;
        }
    }

    if (shareList.length === 1) {
        const globalIdx = profiles.indexOf(shareList[0]);
        openShareSingleProfile(globalIdx >= 0 ? globalIdx : 0);
        return;
    }

    shareModalState = {
        type: type,
        profiles: shareList,
        includeContact: false,
        queue: [],
        existingShares: [],
        recipientSearch: '',
        sharesLoaded: false
    };
    window.shareModalState = shareModalState;
    setShareModalSingleModeVisibility(false);
    const toggle = document.getElementById('shareContactToggle');
    if (toggle) toggle.checked = false;

    const label = type === 'all' ? 'All' : type === 'filtered' ? 'Filtered' : 'Selected';
    document.getElementById('shareModalTitle').innerText = `Share ${label} Profiles on WhatsApp`;
    document.getElementById('shareModalSubtitle').innerText = `Consolidated export of ${shareList.length} profiles`;
    document.getElementById('shareProfileCountBadge').innerText = `${shareList.length} profiles`;
    document.getElementById('shareMultiNotice').classList.remove('hidden');
    document.getElementById('sharePreviewText').innerText = formatMultiProfileWhatsApp(shareList, false);

    lockModalScroll();
    document.getElementById('shareWhatsAppModal').classList.remove('hidden');
}

function toggleShareContactDetails(checked) {
    shareModalState.includeContact = checked;
    if (shareModalState.type === 'single') {
        document.getElementById('sharePreviewText').innerText = formatSingleProfileWhatsApp(shareModalState.profiles[0], checked);
    } else {
        document.getElementById('sharePreviewText').innerText = formatMultiProfileWhatsApp(shareModalState.profiles, checked);
    }
}

async function executeShareWhatsApp() {
    if (!shareModalState.profiles || shareModalState.profiles.length === 0) return;

    if (shareModalState.type === 'single') {
        const text = formatSingleProfileWhatsApp(shareModalState.profiles[0], shareModalState.includeContact);
        const waUrl = 'https://wa.me/?text=' + encodeURIComponent(sanitizeWhatsAppUrlText(text));
        window.open(waUrl, '_blank');
        closeShareModal();
    } else {
        const text = formatMultiProfileWhatsApp(shareModalState.profiles, shareModalState.includeContact);
        const filename = `noor-e-nikah-${shareModalState.type}-profiles-${getTodayDate()}.csv`;
        const csvValidation = validateProfileCsvPayload(
            shareModalState.profiles,
            shareModalState.profiles.length,
            `WhatsApp Share (${shareModalState.type})`,
            shareModalState.includeContact
        );
        if (!csvValidation.ok) {
            closeShareModal();
            showDialog('warning', csvValidation.title, csvValidation.message);
            return;
        }
        const csvContent = csvValidation.csvContent;

        let sharedSuccessfully = false;
        try {
            if (navigator.canShare && typeof File !== 'undefined') {
                const file = new File([csvContent], filename, { type: 'text/csv' });
                if (navigator.canShare({ files: [file] })) {
                    await navigator.share({
                        title: 'Noor-E-Nikah Profiles Export',
                        text: text,
                        files: [file]
                    });
                    sharedSuccessfully = true;
                    closeShareModal();
                }
            }
        } catch (err) {
            console.log("Web Share API not completed or cancelled, using fallback", err);
        }

        if (!sharedSuccessfully) {
            downloadCsvFile(csvContent, filename);
            const waUrl = 'https://wa.me/?text=' + encodeURIComponent(sanitizeWhatsAppUrlText(text));
            window.open(waUrl, '_blank');
            closeShareModal();
            showDialog('info', 'File Downloaded', `The profile export CSV file (${filename}) has been downloaded. WhatsApp is now open so you can attach the downloaded file.`);
        }
    }
}

// List View
function renderListView() {
    const filtered = getFilteredProfiles();
    
    // Header Titles
    const titles = {
        'all': {t: 'All Profiles', s: 'Manage and view all registered matrimonial profiles.'},
        'pending': {t: 'Pending Review', s: `Profiles submitted but not yet reviewed. (${filtered.length} pending)`},
        'reviewed': {t: 'Reviewed Profiles', s: `Candidate profiles that have been reviewed and approved. (${filtered.length} profiles)`},
        'shortlisted': {t: 'Shortlisted Profiles', s: 'Profiles selected for possible matchmaking consideration.'},
        'contacted': {t: 'Contacted Profiles', s: 'Profiles where the family/candidate has already been contacted.'},
        'followup': {t: 'Follow Up', s: 'Profiles requiring follow-up communication.'},
        'closed': {t: 'Closed Profiles', s: 'Profiles that have been completed, paired or archived.'},
        'cancelled': {t: 'Cancelled Profiles', s: 'Profiles that have been cancelled or withdrawn.'},
        'notes': {t: 'Profile Notes', s: 'Internal administrative notes on profiles.'}
    };
    if (titles[listType]) {
        document.getElementById('listTitle').innerText = titles[listType].t;
        document.getElementById('listSubtitle').innerText = titles[listType].s;
    }

    // Synchronize search clear button, quick status dropdown & filter dot
    const listSearchInput = document.getElementById('listSearchInput');
    const listSearchClearBtn = document.getElementById('listSearchClearBtn');
    if (listSearchClearBtn && listSearchInput) {
        if (listSearchInput.value.trim()) listSearchClearBtn.classList.remove('hidden');
        else listSearchClearBtn.classList.add('hidden');
    }
    const quickStatusEl = document.getElementById('quickListStatusFilter');
    if (quickStatusEl) {
        const targetSt = activeFilters.status || 'All';
        const hasOpt = Array.from(quickStatusEl.options).some(o => o.value === targetSt);
        quickStatusEl.value = hasOpt ? targetSt : 'All';
    }
    const activeEntries = getActiveFilterEntries();
    const hasFilters = activeEntries.length > 0;
    const listFilterDot = document.getElementById('listActiveFilterDot');
    if (listFilterDot) {
        listFilterDot.textContent = String(activeEntries.length);
        listFilterDot.classList.toggle('hidden', !hasFilters);
        listFilterDot.classList.toggle('inline-flex', hasFilters);
    }

    // Filter Chips Render
    let chipsHTML = '';
    activeEntries.forEach(([k, v]) => {
        const { label, displayVal } = formatActiveFilterChip(k, v);
        chipsHTML += `<span class="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gold/30 text-wine rounded-full text-[11px] font-bold uppercase shadow-sm"><span>${escapeHtml(label)}: ${escapeHtml(displayVal)}</span><button type="button" onclick="removeDashboardFilter('${escapeHtml(k)}')" class="text-wine/50 hover:text-wine leading-none" title="Remove filter">✕</button></span>`;
    });
    const chipsContainer = document.getElementById('activeFiltersContainer');
    if (chipsContainer) {
        if(chipsHTML) {
            chipsContainer.innerHTML = chipsHTML + '<button onclick="clearFilters()" class="text-[12px] font-bold text-wine/60 underline ml-2 hover:text-wine p-2">Clear All</button>';
            chipsContainer.classList.remove('hidden');
        } else {
            chipsContainer.classList.add('hidden');
        }
    }

    const tbody = document.getElementById('listTableBody');
    const thead = document.getElementById('listTableHeader');
    const mobCont = document.getElementById('listMobileCards');
    const paginationEl = document.getElementById('listPagination');
    
    // Pagination calculations
    const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pagedProfiles = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    // Update selection counters & toolbars
    updateSelectionUI(filtered, pagedProfiles);

    if (filtered.length === 0) {
        const searchInput = document.getElementById('listSearchInput');
        const searchVal = searchInput ? searchInput.value.trim() : '';
        const emptyMsg = searchVal
            ? `No profiles found matching "<span class="font-semibold text-wine">${escapeHtml(searchVal)}</span>".`
            : `No profiles found for this view.`;
        const adviceMsg = searchVal
            ? `<p class="text-xs text-wine/60 mt-1">Check the Profile ID (e.g. <span class="font-mono font-medium text-wine">NN-2026-34</span> or <span class="font-mono font-medium text-wine">2026-34</span>) or adjust your search filters.</p>`
            : '';

        if(thead) thead.innerHTML = '<tr><th class="p-4 text-center">Profiles</th></tr>';
        if(tbody) tbody.innerHTML = `<tr><td colspan="10" class="p-12 text-center text-wine/70 text-sm">
            <div class="max-w-md mx-auto flex flex-col items-center justify-center gap-2">
                <div class="w-12 h-12 rounded-full bg-gold/10 flex items-center justify-center text-wine/40 mb-1">
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
                </div>
                <p class="font-medium text-wine/90 text-base">${emptyMsg}</p>
                ${adviceMsg}
            </div>
        </td></tr>`;
        if(mobCont) mobCont.innerHTML = `<div class="p-8 text-center text-wine/70 text-sm bg-white rounded-2xl border border-gold/20 shadow-sm flex flex-col items-center justify-center gap-2">
            <div class="w-12 h-12 rounded-full bg-gold/10 flex items-center justify-center text-wine/40 mb-1">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
            </div>
            <p class="font-medium text-wine/90">${emptyMsg}</p>
            ${adviceMsg}
        </div>`;
        if(paginationEl) paginationEl.classList.add('hidden');
        return;
    }

    // Render pagination controls
    if (paginationEl) {
        paginationEl.classList.remove('hidden');
        paginationEl.innerHTML = `
            <div class="text-xs text-wine/70">
                Showing <span class="font-bold text-wine">${startIdx + 1}</span> to <span class="font-bold text-wine">${Math.min(startIdx + PAGE_SIZE, filtered.length)}</span> of <span class="font-bold text-wine">${filtered.length}</span> profiles
            </div>
            <div class="flex items-center gap-1.5">
                <button onclick="changePage(${currentPage - 1})" ${currentPage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 border border-gold/20 rounded-lg text-xs font-medium text-wine hover:bg-[#FAF8F5] transition disabled:opacity-30 disabled:cursor-not-allowed">Previous</button>
                <span class="px-2 text-xs font-semibold text-wine">Page ${currentPage} of ${totalPages}</span>
                <button onclick="changePage(${currentPage + 1})" ${currentPage >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 border border-gold/20 rounded-lg text-xs font-medium text-wine hover:bg-[#FAF8F5] transition disabled:opacity-30 disabled:cursor-not-allowed">Next</button>
            </div>
        `;
    }

    const renderTableAndCards = (profilesArray, columnsHtml, desktopRowFn, mobileCardFn) => {
        if(thead) thead.innerHTML = `<tr>${columnsHtml}</tr>`;
        if(tbody) tbody.innerHTML = profilesArray.map(p => desktopRowFn(p, profiles.indexOf(p))).join('');
        if(mobCont) mobCont.innerHTML = profilesArray.map(p => mobileCardFn(p, profiles.indexOf(p))).join('');
        updateSelectionUI(filtered, profilesArray);
    };

    if (listType === 'followup') {
        const today = new Date().setHours(0,0,0,0);
        const overdue = [], due = [], upcoming = [];

        pagedProfiles.forEach(p => {
            if(!p.followUpDate) return overdue.push(p);
            let d = new Date(p.followUpDate).setHours(0,0,0,0);
            if(d < today) overdue.push(p);
            else if(d === today) due.push(p);
            else upcoming.push(p);
        });
        
        const cols = `<th class="p-4 w-12 text-center"><input type="checkbox" id="selectAllHeaderCheckbox" onclick="handleHeaderCheckboxClick(event)" onchange="handleHeaderCheckboxClick(event)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer" aria-label="Select all profiles in current view"></th><th class="p-4">Profile ID</th><th class="p-4">Candidate</th><th class="p-4">Contact</th><th class="p-4">Follow-up Info</th><th class="p-4">Status</th><th class="p-4 text-right">Actions</th>`;
        const deskRow = (p, idx) => `
            <tr class="border-b border-gold/10 hover:bg-[#FAF8F5] transition ${selectedProfileIds.has(p.id) ? 'bg-[#FAF8F5]' : ''}">
                <td class="p-4 text-center">
                    <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="profile-checkbox w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                </td>
                <td class="p-4 font-bold text-[13px] text-wine">${p.profileId}</td>
                <td class="p-4"><p class="font-medium text-[14px] text-wine">${p['Full Name']|| '—'}</p></td>
                <td class="p-4 text-[13px] text-wine/80">${p.Mobile|| '—'}</td>
                <td class="p-4 text-[12px]"><p class="font-bold">${p.followUpDate|| '—'} ${p.followUpTime||''}</p><p class="text-wine/60 truncate max-w-xs">${p.followUpNote||''}</p></td>
                <td class="p-4">${getStatusBadge(p)}</td>
                <td class="p-4 text-right flex justify-end gap-1 flex-wrap">
                    <button onclick="viewProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm hover:border-gold transition">View</button>
                    <button onclick="exportSingleProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm hover:border-gold transition inline-flex items-center gap-1" title="Download CSV">
                        <svg class="w-3 h-3 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                        <span>CSV</span>
                    </button>
                    <button onclick="openShareSingleProfile(${idx})" class="px-2.5 py-1.5 bg-[#25D366]/10 border border-[#25D366]/30 rounded-lg text-[10px] uppercase font-bold text-[#1E7E34] hover:bg-[#25D366]/20 transition inline-flex items-center gap-1" title="Share WhatsApp">
                        <svg class="w-3 h-3 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        <span>Share</span>
                    </button>
                    <button onclick="changeStatus(${idx},'Contacted')" class="px-2.5 py-1.5 bg-green-50 border border-green-200 text-green-700 rounded-lg text-[10px] uppercase font-bold shadow-sm">Complete</button>
                    <button onclick="openFollowUp(${idx})" class="px-2.5 py-1.5 bg-purple-50 border border-purple-200 text-purple-700 rounded-lg text-[10px] uppercase font-bold shadow-sm">Reschedule</button>
                    <button onclick="openDeleteQueryModal(${idx})" class="px-2.5 py-1.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-lg text-[10px] uppercase font-bold shadow-sm transition inline-flex items-center gap-1" title="Delete Query">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>Delete</span>
                    </button>
                </td>
            </tr>`;
        
        const mobCard = (p, idx) => `
            <div class="bg-white p-5 rounded-2xl shadow-sm border border-gold/20 flex flex-col gap-3 ${selectedProfileIds.has(p.id) ? 'ring-2 ring-wine/20 bg-[#FAF8F5]/40' : ''}">
                <div class="flex justify-between items-start">
                    <div class="flex items-center gap-3">
                        <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                        <div>
                            <h4 class="font-serif font-bold text-wine text-[18px] leading-tight">${p['Full Name']|| '—'}</h4>
                            <p class="text-[11px] font-bold text-wine/50 uppercase tracking-widest mt-0.5">${p.profileId}</p>
                        </div>
                    </div>
                    ${getStatusBadge(p)}
                </div>
                <div class="bg-purple-50/50 p-3 rounded-xl border border-purple-100 text-[13px]">
                    <div class="font-bold text-wine mb-1">${p.followUpDate|| '—'} ${p.followUpTime||''}</div>
                    <div class="text-wine/70 leading-snug">${p.followUpNote||'No note provided.'}</div>
                </div>
                <div class="grid grid-cols-2 gap-2 mt-2">
                    <button onclick="viewProfile(${idx})" class="py-3 bg-white border border-gold/30 rounded-xl text-[12px] uppercase font-bold text-wine shadow-sm">View Profile</button>
                    <button onclick="changeStatus(${idx},'Contacted')" class="py-3 bg-green-50 border border-green-200 text-green-700 rounded-xl text-[12px] uppercase font-bold shadow-sm">Complete</button>
                    <button onclick="exportSingleProfile(${idx})" class="py-2.5 bg-white border border-gold/30 rounded-xl text-[11px] uppercase font-bold text-wine shadow-sm flex items-center justify-center gap-1.5 hover:border-gold transition">
                        <svg class="w-3.5 h-3.5 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                        <span>Download CSV</span>
                    </button>
                    <button onclick="openShareSingleProfile(${idx})" class="py-2.5 bg-[#25D366]/10 border border-[#25D366]/30 text-[#1E7E34] rounded-xl text-[11px] uppercase font-bold shadow-sm flex items-center justify-center gap-1.5 hover:bg-[#25D366]/20 transition">
                        <svg class="w-3.5 h-3.5 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        <span>Share WhatsApp</span>
                    </button>
                    <button onclick="openFollowUp(${idx})" class="col-span-2 py-3 bg-purple-50 border border-purple-200 text-purple-700 rounded-xl text-[12px] uppercase font-bold shadow-sm mt-1">Reschedule</button>
                    <button onclick="openDeleteQueryModal(${idx})" class="col-span-2 py-2.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-xl text-[12px] uppercase font-bold shadow-sm flex items-center justify-center gap-1.5 mt-1 active:scale-[0.98] transition">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>Delete Query</span>
                    </button>
                </div>
            </div>`;

        if(thead) thead.innerHTML = `<tr>${cols}</tr>`;
        
        let deskHtml = '', mobHtml = '';
        if(overdue.length) {
            deskHtml += `<tr><td colspan="7" class="p-3 bg-red-50 text-red-800 font-bold text-xs uppercase tracking-wider">Overdue</td></tr>`;
            deskHtml += overdue.map(p => deskRow(p, profiles.indexOf(p))).join('');
            mobHtml += `<div class="px-2 py-1 text-red-800 font-bold text-xs uppercase tracking-wider">Overdue</div>`;
            mobHtml += overdue.map(p => mobCard(p, profiles.indexOf(p))).join('');
        }
        if(due.length) {
            deskHtml += `<tr><td colspan="7" class="p-3 bg-blue-50 text-blue-800 font-bold text-xs uppercase tracking-wider">Due Today</td></tr>`;
            deskHtml += due.map(p => deskRow(p, profiles.indexOf(p))).join('');
            mobHtml += `<div class="px-2 py-1 text-blue-800 font-bold text-xs uppercase tracking-wider mt-4">Due Today</div>`;
            mobHtml += due.map(p => mobCard(p, profiles.indexOf(p))).join('');
        }
        if(upcoming.length) {
            deskHtml += `<tr><td colspan="7" class="p-3 bg-gray-50 text-gray-800 font-bold text-xs uppercase tracking-wider">Upcoming</td></tr>`;
            deskHtml += upcoming.map(p => deskRow(p, profiles.indexOf(p))).join('');
            mobHtml += `<div class="px-2 py-1 text-gray-600 font-bold text-xs uppercase tracking-wider mt-4">Upcoming</div>`;
            mobHtml += upcoming.map(p => mobCard(p, profiles.indexOf(p))).join('');
        }
        if(tbody) tbody.innerHTML = deskHtml;
        if(mobCont) mobCont.innerHTML = mobHtml;
        updateSelectionUI(filtered, pagedProfiles);
        return;
    }

    let cols = '', deskRow = null, mobCard = null;
    
    // Generic Mobile Card builder to reduce duplication
    const buildMobCard = (p, idx, fieldsHtml, actionsHtml) => `
        <div class="bg-white p-5 rounded-2xl shadow-sm border border-gold/20 flex flex-col gap-3 relative overflow-hidden ${selectedProfileIds.has(p.id) ? 'ring-2 ring-wine/20 bg-[#FAF8F5]/40' : ''}">
            <div class="flex justify-between items-start">
                <div class="flex items-center gap-3">
                    <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                    <div>
                        <h4 class="font-serif font-bold text-wine text-[18px] leading-tight pr-2">${p['Full Name']|| '—'}</h4>
                        <p class="text-[11px] font-bold text-wine/50 uppercase tracking-widest mt-0.5">${p.profileId}</p>
                    </div>
                </div>
                ${getStatusBadge(p)}
            </div>
            <div class="grid grid-cols-2 gap-x-2 gap-y-3 text-[13px] text-wine/80 mt-1">
                ${fieldsHtml}
            </div>
            <div class="grid grid-cols-2 gap-2 mt-3 pt-4 border-t border-gold/10">
                <button onclick="viewProfile(${idx})" class="py-3 bg-[#FAF8F5] border border-gold/30 rounded-xl text-[12px] uppercase font-bold text-wine shadow-sm active:scale-[0.98] transition-transform">View Details</button>
                ${actionsHtml}
                <button onclick="exportSingleProfile(${idx})" class="py-2.5 bg-white border border-gold/30 rounded-xl text-[11px] uppercase font-bold text-wine shadow-sm flex items-center justify-center gap-1.5 hover:border-gold transition">
                    <svg class="w-3.5 h-3.5 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                    <span>Download CSV</span>
                </button>
                <button onclick="openShareSingleProfile(${idx})" class="py-2.5 bg-[#25D366]/10 border border-[#25D366]/30 text-[#1E7E34] rounded-xl text-[11px] uppercase font-bold shadow-sm flex items-center justify-center gap-1.5 hover:bg-[#25D366]/20 transition">
                    <svg class="w-3.5 h-3.5 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                    <span>Share WhatsApp</span>
                </button>
                <button onclick="openDeleteQueryModal(${idx})" class="col-span-2 py-2.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-xl text-[12px] uppercase font-bold shadow-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                    <span>Delete Query</span>
                </button>
            </div>
        </div>
    `;

    if (listType === 'pending') {
        cols = `<th class="p-4 w-12 text-center"><input type="checkbox" id="selectAllHeaderCheckbox" onclick="handleHeaderCheckboxClick(event)" onchange="handleHeaderCheckboxClick(event)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer" aria-label="Select all profiles in current view"></th><th class="p-4">Profile ID</th><th class="p-4">Candidate</th><th class="p-4">Gender/Age</th><th class="p-4">City</th><th class="p-4">Reg Date</th><th class="p-4">Status</th><th class="p-4 text-right">Actions</th>`;
        deskRow = (p, idx) => `
            <tr class="border-b border-gold/10 hover:bg-[#FAF8F5] transition ${selectedProfileIds.has(p.id) ? 'bg-[#FAF8F5]' : ''}">
                <td class="p-4 text-center">
                    <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="profile-checkbox w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                </td>
                <td class="p-4 font-bold text-[13px] text-wine">${p.profileId}</td>
                <td class="p-4"><p class="font-medium text-[14px] text-wine">${p['Full Name']|| '—'}</p><p class="text-[10px] uppercase text-wine/50">${p['Registering For']|| '—'}${p.Occupation ? ' • ' + p.Occupation : ''}${p.Salary ? ' • ' + formatSalary(p.Salary) : ''}</p></td>
                <td class="p-4 text-[13px] text-wine/80">${p.Gender|| '—'} / ${p.Age|| '—'}</td>
                <td class="p-4 text-[13px] text-wine/80">${p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—')}</td>
                <td class="p-4 text-[12px] text-wine/80">${(p.createdAt || p.created_at || '').split('T')[0] || '—'}</td>
                <td class="p-4">${getStatusBadge(p)}</td>
                <td class="p-4 text-right flex justify-end gap-1 flex-wrap">
                    <button onclick="viewProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm">View Details</button>
                    <button onclick="exportSingleProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm hover:border-gold transition inline-flex items-center gap-1" title="Download CSV">
                        <svg class="w-3 h-3 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                        <span>CSV</span>
                    </button>
                    <button onclick="openShareSingleProfile(${idx})" class="px-2.5 py-1.5 bg-[#25D366]/10 border border-[#25D366]/30 rounded-lg text-[10px] uppercase font-bold text-[#1E7E34] hover:bg-[#25D366]/20 transition inline-flex items-center gap-1" title="Share WhatsApp">
                        <svg class="w-3 h-3 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        <span>Share</span>
                    </button>
                    <button onclick="changeStatus(${idx},'Reviewed')" class="px-2.5 py-1.5 bg-green-50 border border-green-200 text-green-700 rounded-lg text-[10px] uppercase font-bold shadow-sm">Review</button>
                    <button onclick="changeStatus(${idx},'Shortlisted')" class="px-2.5 py-1.5 bg-yellow-50 border border-yellow-200 text-yellow-700 rounded-lg text-[10px] uppercase font-bold shadow-sm">Shortlist</button>
                    <button onclick="openDeleteQueryModal(${idx})" class="px-2.5 py-1.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-lg text-[10px] uppercase font-bold shadow-sm transition inline-flex items-center gap-1" title="Delete Query">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>Delete</span>
                    </button>
                </td>
            </tr>`;
        mobCard = (p, idx) => buildMobCard(p, idx, 
            `<div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Gender / Age</span>${p.Gender|| '—'} • ${p.Age|| '—'}</div>
             <div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Location</span>${p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—')}</div>
             <div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Profession / Salary</span>${p.Occupation || '—'}${p.Salary ? ' • ' + formatSalary(p.Salary) : ''}</div>
             <div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Registered</span>${(p.createdAt || p.created_at || '').split('T')[0] || '—'}</div>`,
            `<button onclick="changeStatus(${idx},'Reviewed')" class="py-3 bg-green-50 border border-green-200 text-green-700 rounded-xl text-[12px] uppercase font-bold shadow-sm active:scale-[0.98]">Review</button>
             <button onclick="changeStatus(${idx},'Shortlisted')" class="col-span-2 py-3 bg-yellow-50 border border-yellow-200 text-yellow-700 rounded-xl text-[12px] uppercase font-bold shadow-sm mt-1 active:scale-[0.98]">Shortlist</button>`
        );
    } 
    else if (listType === 'shortlisted') {
        cols = `<th class="p-4 w-12 text-center"><input type="checkbox" id="selectAllHeaderCheckbox" onclick="handleHeaderCheckboxClick(event)" onchange="handleHeaderCheckboxClick(event)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer" aria-label="Select all profiles in current view"></th><th class="p-4">Profile ID</th><th class="p-4">Candidate</th><th class="p-4">Gender/Age</th><th class="p-4">City</th><th class="p-4">Surname / Maslak</th><th class="p-4">Status</th><th class="p-4 text-right">Actions</th>`;
        deskRow = (p, idx) => `
            <tr class="border-b border-gold/10 hover:bg-[#FAF8F5] transition ${selectedProfileIds.has(p.id) ? 'bg-[#FAF8F5]' : ''}">
                <td class="p-4 text-center">
                    <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="profile-checkbox w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                </td>
                <td class="p-4 font-bold text-[13px] text-wine">${p.profileId}</td>
                <td class="p-4"><p class="font-medium text-[14px] text-wine">${p['Full Name']|| '—'}</p><p class="text-[10px] uppercase text-wine/50">${p['Registering For']|| '—'}${p.Occupation ? ' • ' + p.Occupation : ''}${p.Salary ? ' • ' + formatSalary(p.Salary) : ''}</p></td>
                <td class="p-4 text-[13px] text-wine/80">${p.Gender|| '—'} / ${p.Age|| '—'}</td>
                <td class="p-4 text-[13px] text-wine/80">${p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—')}</td>
                <td class="p-4 text-[12px] text-wine/80"><p>${p['Surname / Biradari']|| '—'}</p><p class="text-[10px] text-wine/50">${p['Maslak']|| '—'}</p></td>
                <td class="p-4">${getStatusBadge(p)}</td>
                <td class="p-4 text-right flex justify-end gap-1 flex-wrap">
                    <button onclick="viewProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm">View</button>
                    <button onclick="exportSingleProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm hover:border-gold transition inline-flex items-center gap-1" title="Download CSV">
                        <svg class="w-3 h-3 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                        <span>CSV</span>
                    </button>
                    <button onclick="openShareSingleProfile(${idx})" class="px-2.5 py-1.5 bg-[#25D366]/10 border border-[#25D366]/30 rounded-lg text-[10px] uppercase font-bold text-[#1E7E34] hover:bg-[#25D366]/20 transition inline-flex items-center gap-1" title="Share WhatsApp">
                        <svg class="w-3 h-3 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        <span>Share</span>
                    </button>
                    <button onclick="changeStatus(${idx},'Contacted')" class="px-2.5 py-1.5 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg text-[10px] uppercase font-bold shadow-sm">Contacted</button>
                    <button onclick="changeStatus(${idx},'Reviewed')" class="px-2.5 py-1.5 bg-gray-50 border border-gray-200 text-gray-700 rounded-lg text-[10px] uppercase font-bold shadow-sm">Remove</button>
                    <button onclick="openDeleteQueryModal(${idx})" class="px-2.5 py-1.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-lg text-[10px] uppercase font-bold shadow-sm transition inline-flex items-center gap-1" title="Delete Query">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>Delete</span>
                    </button>
                </td>
            </tr>`;
        mobCard = (p, idx) => buildMobCard(p, idx, 
            `<div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Gender / Age</span>${p.Gender|| '—'} • ${p.Age|| '—'}</div>
             <div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Location</span>${p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—')}</div>
             <div class="col-span-2"><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Profession / Salary</span>${p.Occupation || '—'}${p.Salary ? ' • ' + formatSalary(p.Salary) : ''}</div>
             <div class="col-span-2"><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Background</span>${p['Surname / Biradari']|| '—'} • ${p['Maslak']|| '—'}</div>`,
            `<button onclick="changeStatus(${idx},'Contacted')" class="py-3 bg-blue-50 border border-blue-200 text-blue-700 rounded-xl text-[12px] uppercase font-bold shadow-sm">Contacted</button>
             <button onclick="changeStatus(${idx},'Reviewed')" class="col-span-2 py-3 bg-gray-50 border border-gray-200 text-gray-700 rounded-xl text-[12px] uppercase font-bold shadow-sm mt-1">Remove from Shortlist</button>`
        );
    }
    else if (listType === 'contacted') {
        cols = `<th class="p-4 w-12 text-center"><input type="checkbox" id="selectAllHeaderCheckbox" onclick="handleHeaderCheckboxClick(event)" onchange="handleHeaderCheckboxClick(event)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer" aria-label="Select all profiles in current view"></th><th class="p-4">Profile ID</th><th class="p-4">Candidate</th><th class="p-4">Gender/Age</th><th class="p-4">City</th><th class="p-4">Contact</th><th class="p-4">Contacted Date</th><th class="p-4 text-right">Actions</th>`;
        deskRow = (p, idx) => `
            <tr class="border-b border-gold/10 hover:bg-[#FAF8F5] transition ${selectedProfileIds.has(p.id) ? 'bg-[#FAF8F5]' : ''}">
                <td class="p-4 text-center">
                    <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="profile-checkbox w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                </td>
                <td class="p-4 font-bold text-[13px] text-wine">${p.profileId}</td>
                <td class="p-4"><p class="font-medium text-[14px] text-wine">${p['Full Name']|| '—'}</p><p class="text-[10px] uppercase text-wine/50">${p['Registering For']|| '—'}${p.Occupation ? ' • ' + p.Occupation : ''}${p.Salary ? ' • ' + formatSalary(p.Salary) : ''}</p></td>
                <td class="p-4 text-[13px] text-wine/80">${p.Gender|| '—'} / ${p.Age|| '—'}</td>
                <td class="p-4 text-[13px] text-wine/80">${p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—')}</td>
                <td class="p-4 text-[13px] text-wine/80">${p.Mobile|| '—'}</td>
                <td class="p-4 text-[12px] text-wine/80">${p.contactedAt ? p.contactedAt.split('T')[0] : '—'}</td>
                <td class="p-4 text-right flex justify-end gap-1 flex-wrap">
                    <button onclick="viewProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm">View</button>
                    <button onclick="exportSingleProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm hover:border-gold transition inline-flex items-center gap-1" title="Download CSV">
                        <svg class="w-3 h-3 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                        <span>CSV</span>
                    </button>
                    <button onclick="openShareSingleProfile(${idx})" class="px-2.5 py-1.5 bg-[#25D366]/10 border border-[#25D366]/30 rounded-lg text-[10px] uppercase font-bold text-[#1E7E34] hover:bg-[#25D366]/20 transition inline-flex items-center gap-1" title="Share WhatsApp">
                        <svg class="w-3 h-3 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        <span>Share</span>
                    </button>
                    <button onclick="openFollowUp(${idx})" class="px-2.5 py-1.5 bg-purple-50 border border-purple-200 text-purple-700 rounded-lg text-[10px] uppercase font-bold shadow-sm">Set Follow Up</button>
                    <button onclick="openDeleteQueryModal(${idx})" class="px-2.5 py-1.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-lg text-[10px] uppercase font-bold shadow-sm transition inline-flex items-center gap-1" title="Delete Query">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>Delete</span>
                    </button>
                </td>
            </tr>`;
        mobCard = (p, idx) => buildMobCard(p, idx, 
            `<div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Gender / Age</span>${p.Gender|| '—'} • ${p.Age|| '—'}</div>
             <div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Location</span>${p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—')}</div>
             <div class="col-span-2"><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Profession / Salary</span>${p.Occupation || '—'}${p.Salary ? ' • ' + formatSalary(p.Salary) : ''}</div>
             <div class="col-span-2"><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Contact</span>${p.Mobile|| '—'}</div>`,
            `<button onclick="openFollowUp(${idx})" class="py-3 bg-purple-50 border border-purple-200 text-purple-700 rounded-xl text-[12px] uppercase font-bold shadow-sm">Follow Up</button>
             <button onclick="changeStatus(${idx},'Closed')" class="col-span-2 py-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-[12px] uppercase font-bold shadow-sm mt-1">Close Profile</button>`
        );
    }
    else if (listType === 'notes') {
        cols = `<th class="p-4 w-12 text-center"><input type="checkbox" id="selectAllHeaderCheckbox" onclick="handleHeaderCheckboxClick(event)" onchange="handleHeaderCheckboxClick(event)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer" aria-label="Select all profiles in current view"></th><th class="p-4">Profile ID</th><th class="p-4">Candidate</th><th class="p-4">Latest Note</th><th class="p-4 text-right">Actions</th>`;
        deskRow = (p, idx) => `
            <tr class="border-b border-gold/10 hover:bg-[#FAF8F5] transition ${selectedProfileIds.has(p.id) ? 'bg-[#FAF8F5]' : ''}">
                <td class="p-4 text-center">
                    <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="profile-checkbox w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                </td>
                <td class="p-4 font-bold text-[13px] text-wine">${p.profileId}</td>
                <td class="p-4"><p class="font-medium text-[14px] text-wine">${p['Full Name']|| '—'}</p></td>
                <td class="p-4 text-[13px] text-wine/80 italic break-words max-w-sm">${p.notes.length ? p.notes[p.notes.length-1].text : '—'}</td>
                <td class="p-4 text-right flex justify-end gap-1 flex-wrap">
                    <button onclick="viewProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm">View Notes</button>
                    <button onclick="exportSingleProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm hover:border-gold transition inline-flex items-center gap-1" title="Download CSV">
                        <svg class="w-3 h-3 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                        <span>CSV</span>
                    </button>
                    <button onclick="openShareSingleProfile(${idx})" class="px-2.5 py-1.5 bg-[#25D366]/10 border border-[#25D366]/30 rounded-lg text-[10px] uppercase font-bold text-[#1E7E34] hover:bg-[#25D366]/20 transition inline-flex items-center gap-1" title="Share WhatsApp">
                        <svg class="w-3 h-3 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        <span>Share</span>
                    </button>
                    <button onclick="openDeleteQueryModal(${idx})" class="px-2.5 py-1.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-lg text-[10px] uppercase font-bold shadow-sm transition inline-flex items-center gap-1" title="Delete Query">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>Delete</span>
                    </button>
                </td>
            </tr>`;
        mobCard = (p, idx) => `
            <div class="bg-white p-5 rounded-2xl shadow-sm border border-gold/20 flex flex-col gap-3 ${selectedProfileIds.has(p.id) ? 'ring-2 ring-wine/20 bg-[#FAF8F5]/40' : ''}">
                <div class="flex justify-between items-start">
                    <div class="flex items-center gap-3">
                        <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                        <div>
                            <h4 class="font-serif font-bold text-wine text-[18px] leading-tight">${p['Full Name']|| '—'}</h4>
                            <p class="text-[11px] font-bold text-wine/50 uppercase tracking-widest mt-0.5">${p.profileId}</p>
                        </div>
                    </div>
                </div>
                <div class="bg-yellow-50/50 p-4 rounded-xl border border-yellow-100/50 text-[14px] italic text-wine/80">
                    "${p.notes.length ? p.notes[p.notes.length-1].text : '—'}"
                </div>
                <div class="grid grid-cols-2 gap-2 mt-1">
                    <button onclick="viewProfile(${idx})" class="py-3 bg-[#FAF8F5] border border-gold/30 rounded-xl text-[12px] uppercase font-bold text-wine shadow-sm">Open Profile</button>
                    <button onclick="exportSingleProfile(${idx})" class="py-2.5 bg-white border border-gold/30 rounded-xl text-[11px] uppercase font-bold text-wine shadow-sm flex items-center justify-center gap-1.5 hover:border-gold transition">
                        <svg class="w-3.5 h-3.5 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                        <span>CSV</span>
                    </button>
                    <button onclick="openShareSingleProfile(${idx})" class="py-2.5 bg-[#25D366]/10 border border-[#25D366]/30 text-[#1E7E34] rounded-xl text-[11px] uppercase font-bold shadow-sm flex items-center justify-center gap-1.5 hover:bg-[#25D366]/20 transition">
                        <svg class="w-3.5 h-3.5 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        <span>Share</span>
                    </button>
                    <button onclick="openDeleteQueryModal(${idx})" class="col-span-2 py-3 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-xl text-[12px] uppercase font-bold shadow-sm flex items-center justify-center gap-1.5">
                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>Delete</span>
                    </button>
                </div>
            </div>`;
    }
    else {
        cols = `<th class="p-4 w-12 text-center"><input type="checkbox" id="selectAllHeaderCheckbox" onclick="handleHeaderCheckboxClick(event)" onchange="handleHeaderCheckboxClick(event)" class="w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer" aria-label="Select all profiles in current view"></th><th class="p-4">Profile ID</th><th class="p-4">Candidate</th><th class="p-4">Gender/Age</th><th class="p-4">Location & Comm</th><th class="p-4">Contact</th><th class="p-4">Status</th><th class="p-4 text-right">Actions</th>`;
        deskRow = (p, idx) => `
            <tr class="border-b border-gold/10 hover:bg-[#FAF8F5] transition ${selectedProfileIds.has(p.id) ? 'bg-[#FAF8F5]' : ''}">
                <td class="p-4 text-center">
                    <input type="checkbox" ${selectedProfileIds.has(p.id) ? 'checked' : ''} onchange="toggleProfileSelection('${p.id}', this.checked)" class="profile-checkbox w-4 h-4 rounded border-gold/40 text-wine focus:ring-wine/20 cursor-pointer">
                </td>
                <td class="p-4 font-bold text-[13px] text-wine">${p.profileId}</td>
                <td class="p-4"><p class="font-medium text-[14px] text-wine">${p['Full Name']|| '—'}</p><p class="text-[10px] uppercase text-wine/50">${p['Registering For']|| '—'}${p.Occupation ? ' • ' + p.Occupation : ''}${p.Salary ? ' • ' + formatSalary(p.Salary) : ''}</p></td>
                <td class="p-4 text-[13px] text-wine/80">${p.Gender|| '—'} / ${p.Age|| '—'}</td>
                <td class="p-4 text-[12px] text-wine/80"><p>${p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—')}</p><p class="text-[10px] text-wine/50">${p['Surname / Biradari']|| '—'}</p></td>
                <td class="p-4 text-[13px] text-wine/80">${p.Mobile|| '—'}</td>
                <td class="p-4">${getStatusBadge(p)}</td>
                <td class="p-4 text-right flex justify-end gap-1.5 flex-wrap">
                    <button onclick="viewProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm">View</button>
                    <button onclick="exportSingleProfile(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm hover:border-gold transition inline-flex items-center gap-1" title="Download CSV">
                        <svg class="w-3 h-3 text-wine/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                        <span>CSV</span>
                    </button>
                    <button onclick="openShareSingleProfile(${idx})" class="px-2.5 py-1.5 bg-[#25D366]/10 border border-[#25D366]/30 rounded-lg text-[10px] uppercase font-bold text-[#1E7E34] hover:bg-[#25D366]/20 transition inline-flex items-center gap-1" title="Share WhatsApp">
                        <svg class="w-3 h-3 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        <span>Share</span>
                    </button>
                    <button onclick="promptStatus(${idx})" class="px-2.5 py-1.5 bg-white border border-gold/30 rounded-lg text-[10px] uppercase font-bold text-wine shadow-sm">Status</button>
                    <button onclick="openDeleteQueryModal(${idx})" class="px-2.5 py-1.5 bg-red-50 border border-red-200/70 text-[#C9436B] hover:bg-red-100 rounded-lg text-[10px] uppercase font-bold shadow-sm transition inline-flex items-center gap-1" title="Delete Query">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        <span>Delete</span>
                    </button>
                </td>
            </tr>`;
        mobCard = (p, idx) => buildMobCard(p, idx, 
            `<div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Gender / Age</span>${p.Gender|| '—'} • ${p.Age|| '—'}</div>
             <div><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Location</span>${p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—')}</div>
             <div class="col-span-2"><span class="block text-[10px] font-bold uppercase text-wine/40 mb-0.5">Profession / Salary</span>${p.Occupation || '—'}${p.Salary ? ' • ' + formatSalary(p.Salary) : ''}</div>`,
            `<button onclick="promptStatus(${idx})" class="py-3 bg-[#FAF8F5] border border-gold/30 rounded-xl text-[12px] uppercase font-bold text-wine shadow-sm">Change Status</button>`
        );
    }
    
    renderTableAndCards(pagedProfiles, cols, deskRow, mobCard);
}

function getStatusBadgeClass(st) {
    if (st === 'New') return 'bg-green-100 text-green-800 border border-green-200';
    if (st === 'Reviewed') return 'bg-teal-50 text-teal-800 border border-teal-200';
    if (st === 'Shortlisted') return 'bg-yellow-100 text-yellow-800 border border-yellow-200';
    if (st === 'Follow Up') return 'bg-purple-100 text-purple-800 border border-purple-200';
    if (st === 'Contacted') return 'bg-blue-100 text-blue-800 border border-blue-200';
    if (st === 'Closed') return 'bg-gray-100 text-gray-500 border border-gray-200';
    if (String(st || '').trim().toLowerCase() === 'nikah done') return 'bg-emerald-100 text-emerald-900 border border-emerald-300';
    return 'bg-gray-100 text-gray-700 border border-gray-200';
}

let pendingStatusChoice = null;
let isUpdatingStatus = false;

function promptStatus(idx) {
    if (idx !== undefined && idx !== null && idx >= 0) {
        activeProfileIndex = idx;
    }
    if (activeProfileIndex === -1 || !profiles[activeProfileIndex]) {
        console.warn("[Admin] promptStatus called without active profile");
        return;
    }
    openChangeStatusModal(activeProfileIndex);
}
window.promptStatus = promptStatus;

function openChangeStatusModal(idx) {
    if (idx !== undefined && idx !== null && idx >= 0) {
        activeProfileIndex = idx;
    }
    const p = profiles[activeProfileIndex];
    if (!p) return;

    lockModalScroll();
    const modal = document.getElementById('changeStatusModal');
    if (!modal) {
        // Fallback to basic dialog if modal not found
        const opts = ['New', 'Reviewed', 'Shortlisted', 'Contacted', 'Follow Up', 'Closed', 'Nikah Done'];
        showDialog('info', 'Change Status', 'Select new status for this profile:', (val) => {
            changeStatus(activeProfileIndex, val, true);
        }, true, 'select', opts, p.status || 'New');
        return;
    }

    const nameEl = document.getElementById('statusModalCandidateName');
    const idEl = document.getElementById('statusModalCandidateId');
    const badgeEl = document.getElementById('statusModalCurrentBadge');
    const reasonInput = document.getElementById('statusModalReasonInput');
    const errorEl = document.getElementById('statusModalError');
    const saveBtn = document.getElementById('statusModalSaveBtn');
    const spinner = document.getElementById('statusModalSpinner');
    const saveText = document.getElementById('statusModalSaveBtnText');

    if (nameEl) nameEl.textContent = p['Full Name'] || p.full_name || 'Candidate';
    if (idEl) idEl.textContent = p.profileId || p.Profile_ID || p.id || '—';
    if (badgeEl) {
        badgeEl.textContent = p.status || 'New';
        badgeEl.className = 'inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-bold uppercase ' + getStatusBadgeClass(p.status);
    }
    if (reasonInput) reasonInput.value = '';
    if (errorEl) {
        errorEl.textContent = '';
        errorEl.classList.add('hidden');
    }
    if (saveBtn) saveBtn.disabled = false;
    if (spinner) spinner.classList.add('hidden');
    if (saveText) saveText.textContent = 'Update Status';
    isUpdatingStatus = false;

    // Select current status pill by default
    selectStatusOption(p.status || 'New');

    modal.classList.remove('hidden');
}
window.openChangeStatusModal = openChangeStatusModal;

function closeChangeStatusModal() {
    if (isUpdatingStatus) return;
    const modal = document.getElementById('changeStatusModal');
    if (modal) modal.classList.add('hidden');
    unlockModalScroll();
}
window.closeChangeStatusModal = closeChangeStatusModal;

function selectStatusOption(statusVal) {
    pendingStatusChoice = statusVal;
    const container = document.getElementById('statusModalPillsContainer');
    if (container) {
        container.querySelectorAll('.status-option-btn').forEach(btn => {
            const btnStatus = btn.getAttribute('data-status');
            const checkIcon = btn.querySelector('.status-check-icon');
            if (btnStatus === statusVal) {
                btn.classList.add('border-gold', 'bg-gold/15', 'ring-2', 'ring-gold/40');
                btn.classList.remove('border-gold/20', 'bg-[#FAF8F5]');
                if (checkIcon) checkIcon.classList.remove('hidden');
            } else {
                btn.classList.remove('border-gold', 'bg-gold/15', 'ring-2', 'ring-gold/40');
                btn.classList.add('border-gold/20', 'bg-[#FAF8F5]');
                if (checkIcon) checkIcon.classList.add('hidden');
            }
        });
    }

    const reasonLabel = document.getElementById('statusModalReasonLabel');
    const reasonInput = document.getElementById('statusModalReasonInput');
    if (statusVal === 'Closed') {
        if (reasonLabel) reasonLabel.textContent = 'Reason for Closing Profile (Optional):';
        if (reasonInput) reasonInput.placeholder = 'e.g. Solemnized Nikah elsewhere, matched through Noor-e-Nikah, withdrew profile...';
    } else if (statusVal === 'Nikah Done') {
        if (reasonLabel) reasonLabel.textContent = 'Nikah Details / Note (Optional):';
        if (reasonInput) reasonInput.placeholder = 'e.g. Nikah solemnized on DD MMM YYYY (outside platform or with Partner ID)...';
    } else {
        if (reasonLabel) reasonLabel.textContent = 'Admin Note / Reason (Optional):';
        if (reasonInput) reasonInput.placeholder = 'e.g. Verified documents, spoke with guardian, scheduled call...';
    }
}
window.selectStatusOption = selectStatusOption;

async function confirmProfileStatusChange() {
    if (isUpdatingStatus) return;
    if (!pendingStatusChoice) {
        const errorEl = document.getElementById('statusModalError');
        if (errorEl) {
            errorEl.textContent = 'Please choose a status.';
            errorEl.classList.remove('hidden');
        }
        return;
    }

    const p = profiles[activeProfileIndex];
    if (!p) {
        closeChangeStatusModal();
        return;
    }

    isUpdatingStatus = true;
    const saveBtn = document.getElementById('statusModalSaveBtn');
    const spinner = document.getElementById('statusModalSpinner');
    const saveText = document.getElementById('statusModalSaveBtnText');
    const errorEl = document.getElementById('statusModalError');

    if (saveBtn) saveBtn.disabled = true;
    if (spinner) spinner.classList.remove('hidden');
    if (saveText) saveText.textContent = 'Updating...';
    if (errorEl) errorEl.classList.add('hidden');

    const nowStr = new Date().toISOString();
    const updateData = { status: pendingStatusChoice, updated_at: nowStr };
    if (pendingStatusChoice === 'Contacted' && !p.contactedAt) updateData.contacted_at = nowStr;
    if (pendingStatusChoice === 'Closed' && !p.closedAt) updateData.closed_at = nowStr;

    const reasonInput = document.getElementById('statusModalReasonInput');
    const reasonText = reasonInput ? reasonInput.value.trim() : '';
    if (reasonText) {
        if (!p.notes) p.notes = [];
        p.notes.push({
            id: Math.random().toString(36).substr(2, 5),
            text: `[Status: ${pendingStatusChoice}] ${reasonText}`,
            date: nowStr
        });
        updateData.notes = p.notes;
    }

    try {
        const { error } = await window.supabaseClient.from('profiles').update(updateData).eq('id', p.id);
        if (error) throw error;

        p.status = pendingStatusChoice;
        p.updatedAt = nowStr;
        if (updateData.contacted_at) p.contactedAt = nowStr;
        if (updateData.closed_at) p.closedAt = nowStr;

        isUpdatingStatus = false;
        closeChangeStatusModal();

        updateSidebarBadges();
        renderListView();
        if (currentView === 'dashboard') initDashboard();
        if (currentView === 'paid99') renderPaid99View();
        if (currentView === 'nikah-done') renderNikahDoneView();
        if (!document.getElementById('profileModal').classList.contains('hidden')) {
            renderProfileModal();
        }

        showAdminNotification(`Status updated to "${pendingStatusChoice}" for ${p['Full Name'] || p.profileId}`, 'success');
    } catch(err) {
        console.error('[Admin] Status update failed:', err);
        isUpdatingStatus = false;
        if (saveBtn) saveBtn.disabled = false;
        if (spinner) spinner.classList.add('hidden');
        if (saveText) saveText.textContent = 'Update Status';
        if (errorEl) {
            errorEl.textContent = 'Failed to update status in Supabase. Please retry.';
            errorEl.classList.remove('hidden');
        }
    }
}
window.confirmProfileStatusChange = confirmProfileStatusChange;

async function changeStatus(idx, st, reRenderModal = false) {
    const p = profiles[idx];
    const nowStr = new Date().toISOString();
    
    let updateData = { status: st, updated_at: nowStr };
    if(st === 'Contacted' && !p.contactedAt) updateData.contacted_at = nowStr;
    if(st === 'Closed' && !p.closedAt) updateData.closed_at = nowStr;
    
    try {
        const { error } = await window.supabaseClient.from('profiles').update(updateData).eq('id', p.id);
        if (error) throw error;
        
        p.status = st;
        p.updatedAt = nowStr;
        if(updateData.contacted_at) p.contactedAt = nowStr;
        if(updateData.closed_at) p.closedAt = nowStr;
        
        updateSidebarBadges();
        renderListView();
        if (currentView === 'dashboard') initDashboard();
        if (currentView === 'paid99') renderPaid99View();
        if (currentView === 'nikah-done') renderNikahDoneView();
        if (reRenderModal) renderProfileModal();
    } catch(err) {
        console.error(err);
        showDialog('info', 'Error', 'Failed to update status.');
    }
}

function openFollowUp(idx) {
    document.getElementById('fuIndex').value = idx;
    document.getElementById('fuDate').value = profiles[idx].followUpDate || '';
    document.getElementById('fuNote').value = profiles[idx].followUpNote || '';
    
    document.getElementById('followUpModal').classList.remove('hidden');
}

async function saveFollowUp() {
    const idx = document.getElementById('fuIndex').value;
    const d = document.getElementById('fuDate').value;
    if(!d) return showDialog('warning', 'Error', 'Date is required');
    
    const p = profiles[idx];
    const n = document.getElementById('fuNote').value;
    const nowStr = new Date().toISOString();
    
    const updateData = {
        follow_up_date: d,
        follow_up_note: n,
        status: 'Follow Up',
        updated_at: nowStr
    };
    
    try {
        const { error } = await window.supabaseClient.from('profiles').update(updateData).eq('id', p.id);
        if (error) throw error;
        
        p.followUpDate = d;
        p.followUpNote = n;
        p.status = 'Follow Up';
        p.updatedAt = nowStr;
        
        updateSidebarBadges();
        document.getElementById('followUpModal').classList.add('hidden');
        renderListView();
        if(currentView === 'dashboard') initDashboard();
        
        if(activeProfileIndex == idx && !document.getElementById('profileModal').classList.contains('hidden')){
            renderProfileModal();
        }
    } catch(err) {
        console.error(err);
        showDialog('info', 'Error', 'Failed to save follow-up.');
    }
}

// ==========================================
// Delete Enquiry / Query Modal & Functionality
// ==========================================
let deleteCandidateIndex = null;
let isDeletingQuery = false;

function showAdminNotification(message, type = 'success') {
    const existing = document.getElementById('adminNotificationToast');
    if (existing) existing.remove();

    const isSuccess = type === 'success';
    const isWarning = type === 'warning';
    
    let bg = 'bg-[#320A16] text-[#D4AF37] border-gold/40';
    let icon = `<svg class="w-5 h-5 text-gold flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`;

    if (isWarning) {
        bg = 'bg-[#422006] text-[#FDE68A] border-amber-500/50';
        icon = `<svg class="w-5 h-5 text-amber-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>`;
    } else if (type === 'error') {
        bg = 'bg-red-900 text-white border-red-500';
        icon = `<svg class="w-5 h-5 text-red-300 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>`;
    }

    const toast = document.createElement('div');
    toast.id = 'adminNotificationToast';
    toast.className = `fixed bottom-6 right-6 z-[300] flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl border ${bg} text-sm font-medium animate-slide-up transition-all duration-300 max-w-md`;
    toast.innerHTML = `${icon}<span>${message}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
        if (toast && toast.parentNode) {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(10px)';
            setTimeout(() => toast.remove(), 300);
        }
    }, 5000);
}

function openDeleteQueryModal(idx) {
    if (idx === null || idx === undefined || !profiles[idx]) return;
    deleteCandidateIndex = idx;
    
    const p = profiles[idx];
    const nameEl = document.getElementById('deleteModalTargetName');
    const idEl = document.getElementById('deleteModalTargetId');
    const errEl = document.getElementById('deleteModalError');
    const spinner = document.getElementById('deleteBtnSpinner');
    const btnText = document.getElementById('deleteBtnText');
    const confirmBtn = document.getElementById('deleteModalConfirmBtn');
    const cancelBtn = document.getElementById('deleteModalCancelBtn');
    
    if (nameEl) nameEl.textContent = p['Full Name'] || 'Candidate / Query';
    if (idEl) idEl.textContent = p.profileId || p.id || '';
    if (errEl) {
        errEl.classList.add('hidden');
        errEl.textContent = '';
    }
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Yes, Delete';
    if (confirmBtn) confirmBtn.disabled = false;
    if (cancelBtn) cancelBtn.disabled = false;
    isDeletingQuery = false;

    lockModalScroll();
    const modal = document.getElementById('deleteQueryModal');
    if (modal) modal.classList.remove('hidden');
}

function closeDeleteQueryModal() {
    if (isDeletingQuery) return; // Prevent closing during active deletion
    const modal = document.getElementById('deleteQueryModal');
    if (modal) modal.classList.add('hidden');
    deleteCandidateIndex = null;
    unlockModalScroll();
}

async function executeDeleteQuery() {
    if (deleteCandidateIndex === null || !profiles[deleteCandidateIndex]) {
        closeDeleteQueryModal();
        return;
    }
    if (isDeletingQuery) return; // Prevent concurrent requests

    isDeletingQuery = true;
    const confirmBtn = document.getElementById('deleteModalConfirmBtn');
    const cancelBtn = document.getElementById('deleteModalCancelBtn');
    const spinner = document.getElementById('deleteBtnSpinner');
    const btnText = document.getElementById('deleteBtnText');
    const errEl = document.getElementById('deleteModalError');

    if (confirmBtn) confirmBtn.disabled = true;
    if (cancelBtn) cancelBtn.disabled = true;
    if (spinner) spinner.classList.remove('hidden');
    if (btnText) btnText.textContent = 'Deleting...';
    if (errEl) {
        errEl.classList.add('hidden');
        errEl.textContent = '';
    }

    const target = profiles[deleteCandidateIndex];
    const targetId = target.id;
    const targetIdx = deleteCandidateIndex;

    try {
        console.log(`[Admin] Initiating permanent deletion of query ID: ${targetId} (${target.profileId || ''})`);
        
        // 1. Delete record from Supabase public.profiles (Strict Admin Delete RLS enforced on exact primary key UUID)
        const { error, count } = await window.supabaseClient
            .from('profiles')
            .delete({ count: 'exact' })
            .eq('id', targetId);

        if (error) {
            throw error;
        }

        // Verify that the database confirms deletion of the record
        if (count === 0 || count === null) {
            throw new Error('Zero records deleted. You may lack permission, or the record was already removed.');
        }

        console.log(`[Admin] Query ${targetId} permanently deleted from database. Verified count: ${count}`);

        // 2. Storage photo cleanup: delete only this customer's photo file from 'profile-photos' bucket
        let photoCleanupFailed = false;
        let photoCleanupErrorMsg = '';

        if (target.photoUrl && typeof target.photoUrl === 'string') {
            let photoPath = target.photoUrl.trim();
            if (photoPath.includes('profile-photos/')) {
                photoPath = photoPath.split('profile-photos/')[1];
            }
            if (photoPath.includes('?')) {
                photoPath = photoPath.split('?')[0];
            }

            // Path safety check: ensure non-empty relative path, strictly within profile-photos
            if (photoPath && photoPath !== '/' && !photoPath.startsWith('/') && !photoPath.includes('..')) {
                try {
                    console.log(`[Admin] Deleting associated photo from 'profile-photos' bucket: ${photoPath}`);
                    const { data: photoData, error: photoErr } = await window.supabaseClient.storage
                        .from('profile-photos')
                        .remove([photoPath]);

                    if (photoErr) {
                        photoCleanupFailed = true;
                        photoCleanupErrorMsg = photoErr.message || 'Storage service error';
                        console.error('[Admin] Storage photo removal failed:', photoErr);
                    } else {
                        console.log('[Admin] Photo deleted successfully from storage:', photoPath, photoData);
                    }
                } catch(pErr) {
                    photoCleanupFailed = true;
                    photoCleanupErrorMsg = pErr.message || 'Storage exception';
                    console.error('[Admin] Storage photo removal exception:', pErr);
                }
            }
        }

        // 3. Remove from local memory state & update UI without page reload
        profiles.splice(targetIdx, 1);

        // If detail modal was open for this record, close it
        if (activeProfileIndex === targetIdx) {
            closeModal();
        } else if (activeProfileIndex > targetIdx) {
            activeProfileIndex--;
        }

        // Reset state and close confirmation popup
        isDeletingQuery = false;
        closeDeleteQueryModal();

        // Refresh UI views and badge counts
        updateSidebarBadges();
        renderListView();
        if (currentView === 'dashboard') {
            initDashboard();
        }

        // 4. Show success or partial-cleanup warning message
        if (photoCleanupFailed) {
            showAdminNotification(
                `Query deleted from database, but photo cleanup failed (${photoCleanupErrorMsg}). Please check storage.`,
                'warning'
            );
        } else {
            showAdminNotification('Query Deleted Successfully', 'success');
        }

    } catch (err) {
        console.error('[Admin] Delete query failed:', err);

        // Reset button states so admin can retry or cancel
        isDeletingQuery = false;
        if (confirmBtn) confirmBtn.disabled = false;
        if (cancelBtn) cancelBtn.disabled = false;
        if (spinner) spinner.classList.add('hidden');
        if (btnText) btnText.textContent = 'Yes, Delete';

        // Display required error message in modal & toast; preserve enquiry in UI
        const errorMsg = 'Unable to Delete Query. Please try again or contact the system administrator.';
        if (errEl) {
            errEl.textContent = errorMsg;
            errEl.classList.remove('hidden');
        }
        showAdminNotification(errorMsg, 'error');
    }
}

function initDeleteQueryModalListeners() {
    const cancelBtn = document.getElementById('deleteModalCancelBtn');
    const closeX = document.getElementById('deleteModalCloseX');
    const backdrop = document.getElementById('deleteQueryBackdrop');
    const confirmBtn = document.getElementById('deleteModalConfirmBtn');
    const modal = document.getElementById('deleteQueryModal');

    if (cancelBtn) cancelBtn.addEventListener('click', closeDeleteQueryModal);
    if (closeX) closeX.addEventListener('click', closeDeleteQueryModal);
    if (backdrop) backdrop.addEventListener('click', closeDeleteQueryModal);
    if (confirmBtn) confirmBtn.addEventListener('click', executeDeleteQuery);
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal || e.target === backdrop) {
                closeDeleteQueryModal();
            }
        });
    }

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            // 1. Close any open dropdowns
            closeAllDropdowns();

            // 2. Close temp dialog if active
            const tempDialog = document.getElementById('tempDialog');
            if (tempDialog) {
                closeTempDialog();
                return;
            }

            // 3. Close delete query confirmation modal
            const delModal = document.getElementById('deleteQueryModal');
            if (delModal && !delModal.classList.contains('hidden')) {
                closeDeleteQueryModal();
                return;
            }

            // 4. Close follow-up share update modal
            const fuUpdateModal = document.getElementById('followUpUpdateModal');
            if (fuUpdateModal && !fuUpdateModal.classList.contains('hidden')) {
                closeFollowUpUpdateModal();
                return;
            }

            // 5. Close WhatsApp sharing modal
            const shareModal = document.getElementById('shareWhatsAppModal');
            if (shareModal && !shareModal.classList.contains('hidden')) {
                closeShareModal();
                return;
            }

            // 5. Close follow up modal
            const fuModal = document.getElementById('followUpModal');
            if (fuModal && !fuModal.classList.contains('hidden')) {
                closeFollowUpModal();
                return;
            }

            // 6. Close filter modal
            const fltModal = document.getElementById('filterModal');
            if (fltModal && !fltModal.classList.contains('hidden')) {
                closeFilterModal();
                return;
            }

            // 7. Close profile detail modal
            const profModal = document.getElementById('profileModal');
            if (profModal && !profModal.classList.contains('hidden')) {
                closeModal();
                return;
            }
        }
    });
}

// Global confirmDelete alias for backward compatibility
function confirmDelete(idx) {
    openDeleteQueryModal(idx);
}

// Profile Modal (View/Edit)
const pFields = [
    {group: 'BASIC', f: ['Full Name', 'Registering For', 'Gender', 'Age', 'Date of Birth', 'Marital Status', 'Height', 'Skin Colour']},
    {group: 'PROFESSIONAL', f: ['Education', 'Occupation', 'Salary (₹)', 'City', 'State', 'Mother Tongue', 'Languages Known']},
    {group: 'FAMILY & RELIGIOUS', f: ['Surname / Biradari', "Father's Occupation", "Mother's Occupation", 'Brothers', 'Sisters', 'Native Place', 'Family Type', 'Maslak', 'Religious Preference']},
    {group: 'ABOUT CANDIDATE', f: ['About Candidate']},
    {group: 'MATCH PREFERENCES', f: ['Preferred Age Range', 'Preferred Location', 'Preferred Education', 'Preferred Profession', 'Other Preferences']},
    {group: 'CONTACT', f: ['Guardian Name', 'Relationship', 'Mobile', 'WhatsApp', 'Preferred Contact Time', 'Email Address']}
];

// Supabase Data Mapping



function viewProfile(idx) {
    activeProfileIndex = idx;
    isEditMode = false;
    window._profileHistoryActiveTab = 'shared_to';
    lockModalScroll();
    document.getElementById('profileModal').classList.remove('hidden');
    renderProfileModal();
}
function closeModal() {
    document.getElementById('profileModal').classList.add('hidden');
    unlockModalScroll();
}

function renderProfileModal() {
    const p = profiles[activeProfileIndex];
    if (!p) return;

// Supabase Data Mapping


    let html = '';
    
    // Header Info
    html += `
        <div class="mb-6 flex flex-wrap items-center gap-4 md:gap-8 p-4 md:p-5 bg-[#FAF8F5] rounded-xl border border-gold/20 shadow-sm">
            <div class="w-full sm:w-auto"><span class="block text-[10px] text-wine/50 font-bold uppercase tracking-wider mb-1">Profile ID</span><span class="font-serif text-xl font-semibold text-wine">${p.profileId}</span></div>
            <div class="w-1/2 sm:w-auto"><span class="block text-[10px] text-wine/50 font-bold uppercase tracking-wider mb-1">Registration Date</span><span class="font-serif text-lg md:text-xl font-semibold text-wine">${(p.createdAt || p.created_at || '').split('T')[0] || '—'}</span></div>
            <div class="w-1/2 sm:w-auto"><span class="block text-[10px] text-wine/50 font-bold uppercase tracking-wider mb-1">Current Status</span><span class="font-serif text-lg md:text-xl font-semibold text-wine">${p.status}</span></div>
            <div class="w-full sm:w-auto sm:ml-auto flex items-center">
                <label for="profilePaid99Checkbox" class="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-between sm:justify-start gap-3 px-3.5 py-2 rounded-xl border ${p.isPaid99 ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-white border-gold/30 text-wine'} cursor-pointer shadow-xs transition select-none">
                    <span class="flex items-center gap-2.5">
                        <input type="checkbox" id="profilePaid99Checkbox" ${p.isPaid99 ? 'checked' : ''} onchange="toggleProfilePaid99(${activeProfileIndex}, this.checked)" class="w-5 h-5 rounded border-gold/40 text-emerald-600 accent-emerald-600 focus:ring-emerald-500 cursor-pointer">
                        <span class="text-xs font-bold uppercase tracking-wider">Paid ₹99</span>
                    </span>
                    ${p.isPaid99 ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">Verified</span>' : '<span class="text-[10px] text-wine/50 font-medium">Unpaid</span>'}
                </label>
            </div>
        </div>
    `;

    // Photo Section
    html += `
        <div class="mb-6 bg-white border border-gold/20 rounded-xl p-4 shadow-sm flex flex-col md:flex-row items-center gap-6">
            <div class="w-32 h-32 flex-shrink-0 bg-[#FAF8F5] rounded-xl border border-gold/30 overflow-hidden flex items-center justify-center relative">
                <img id="modalProfilePhoto" src="" class="w-full h-full object-cover hidden" alt="Profile Photo">
                <div id="modalPhotoPlaceholder" class="text-[10px] uppercase font-bold text-wine/50 text-center px-2">Loading...</div>
            </div>
            <div class="text-center md:text-left">
                <h4 class="font-serif text-lg font-bold text-wine mb-1">Profile Photo</h4>
                <p class="text-[12px] font-medium text-wine/60" id="modalPhotoStatus">Checking secure storage...</p>
                <button id="modalPhotoViewBtn" class="mt-3 hidden px-4 py-2 bg-wine/10 text-wine rounded-lg text-[11px] font-bold uppercase transition hover:bg-wine/20">View Full Image</button>
            </div>
        </div>
    `;

    // Matchmaking Workflow Visualizer
    const stages = ['New', 'Reviewed', 'Shortlisted', 'Contacted', 'Follow Up', 'Closed'];

// Supabase Data Mapping


    const currIdx = stages.indexOf(p.status);
    html += `<div class="mb-8"><h4 class="font-serif text-sm text-wine/60 font-bold tracking-widest mb-4 uppercase border-b border-gold/20 pb-2">Matchmaking Workflow</h4>
        <div class="flex flex-col md:flex-row md:items-center overflow-x-hidden md:overflow-x-auto pb-2 gap-0 md:gap-2 pl-4 md:pl-0 border-l-2 md:border-l-0 border-gold/30 md:border-transparent ml-2 md:ml-0">`;
    stages.forEach((s, i) => {
        let active = s === p.status ? 'bg-wine text-white border-wine shadow-md' : (i < currIdx && p.status !== 'New' && p.status !== 'Closed' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-gray-50 text-gray-400 border-gray-200');
        
        // Vertical timeline dots on mobile
        let dot = s === p.status ? '<div class="md:hidden w-3 h-3 rounded-full bg-wine absolute -left-[23px] top-1/2 -translate-y-1/2 border-2 border-white"></div>' : '<div class="md:hidden w-3 h-3 rounded-full bg-gold/40 absolute -left-[23px] top-1/2 -translate-y-1/2 border-2 border-white"></div>';

        html += `<div class="flex items-center md:block relative mb-4 md:mb-0">`;
        html += dot;
        html += `<div class="px-4 py-3 md:py-2 rounded-xl text-[13px] md:text-[11px] font-bold uppercase tracking-wider border whitespace-nowrap transition-all w-full md:w-auto md:text-center ${active}">${s}</div>`;
        html += `</div>`;
        
        // Horizontal arrow on desktop
        if(i < stages.length - 1) {
            html += `<div class="hidden md:block text-gray-300">→</div>`;
        }
    });
    html += `</div></div>`;

    // Quick Actions
    if (!isEditMode) {
        html += `<div class="mb-8 p-4 md:p-5 bg-white border border-gold/20 rounded-xl shadow-sm"><h4 class="font-serif text-sm text-wine/60 font-bold tracking-widest mb-4 border-b border-gold/20 pb-2 uppercase">Quick Actions</h4><div class="grid grid-cols-1 sm:grid-cols-2 lg:flex gap-3">`;
        if(p.status === 'New') {
            html += `<button onclick="changeStatus(${activeProfileIndex},'Reviewed', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 transition shadow-sm">Mark as Reviewed</button>`;
            html += `<button onclick="changeStatus(${activeProfileIndex},'Shortlisted', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-yellow-50 text-yellow-700 border border-yellow-200 hover:bg-yellow-100 transition shadow-sm">Shortlist</button>`;
        } else if(p.status === 'Reviewed') {
            html += `<button onclick="changeStatus(${activeProfileIndex},'Shortlisted', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-yellow-50 text-yellow-700 border border-yellow-200 hover:bg-yellow-100 transition shadow-sm">Shortlist</button>`;
            html += `<button onclick="changeStatus(${activeProfileIndex},'Contacted', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition shadow-sm">Mark as Contacted</button>`;
        } else if(p.status === 'Shortlisted') {
            html += `<button onclick="changeStatus(${activeProfileIndex},'Contacted', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition shadow-sm">Mark as Contacted</button>`;
            html += `<button onclick="openFollowUp(${activeProfileIndex})" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition shadow-sm">Set Follow Up</button>`;
            html += `<button onclick="changeStatus(${activeProfileIndex},'Reviewed', true)" class="w-full lg:col-span-2 lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 transition shadow-sm">Remove from Shortlist</button>`;
        } else if(p.status === 'Contacted') {
            html += `<button onclick="openFollowUp(${activeProfileIndex})" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition shadow-sm">Set Follow Up</button>`;
        } else if(p.status === 'Follow Up') {
            html += `<button onclick="changeStatus(${activeProfileIndex},'Contacted', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 transition shadow-sm">Mark Follow-up Complete</button>`;
            html += `<button onclick="openFollowUp(${activeProfileIndex})" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition shadow-sm">Reschedule</button>`;
        } else if(p.status === 'Closed') {
            html += `<button onclick="changeStatus(${activeProfileIndex},'Reviewed', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 transition shadow-sm">Reopen Profile</button>`;
        } else if(String(p.status || '').trim().toLowerCase() === 'nikah done') {
            html += `<span class="inline-flex items-center px-3.5 py-2.5 rounded-xl md:rounded-lg text-[12px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200">💍 Nikah Done — Excluded from AI Matching &amp; WhatsApp Sharing</span>`;
            html += `<button onclick="changeStatus(${activeProfileIndex},'Reviewed', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 transition shadow-sm lg:ml-auto">Reopen to Reviewed</button>`;
        }
        
        if (p.status !== 'Closed' && String(p.status || '').trim().toLowerCase() !== 'nikah done') {
            html += `<button onclick="changeStatus(${activeProfileIndex},'Closed', true)" class="w-full lg:w-auto px-4 py-3.5 md:py-2.5 rounded-xl md:rounded-lg text-[13px] md:text-xs font-bold uppercase bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition shadow-sm lg:ml-auto">Close Profile</button>`;
        }
        html += `</div></div>`;
    }

    // Profile Fields (1 col mobile, 3 desktop)
    pFields.forEach(g => {
        html += `<div class="mb-8"><h4 class="font-serif text-sm text-wine/60 font-bold tracking-widest mb-4 border-b border-gold/20 pb-2 uppercase">${g.group}</h4><div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">`;
        g.f.forEach(f => {
            const key = f;
            const rawVal = p[key];
            const val = (rawVal !== undefined && rawVal !== null) ? String(rawVal).trim() : '';
            const safeId = 'edit_' + key.replace(/[^a-zA-Z]/g, '');
            const isFullWidth = (key === 'About Candidate' || key === 'Other Preferences');
            const colClass = isFullWidth ? 'col-span-1 md:col-span-2 lg:col-span-3' : '';
            if(isEditMode) {
                if(isFullWidth) {
                    html += `<div class="${colClass}"><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1.5">${key}</span>
                    <textarea id="${safeId}" rows="3" class="w-full bg-[#FAF8F5] px-4 md:px-3 py-3 md:py-2.5 border border-gold/30 rounded-xl text-[16px] md:text-[14px] text-wine focus:outline-none focus:border-wine/50">${val.replace(/"/g,'&quot;')}</textarea></div>`;
                } else if (key === 'Salary (₹)' || key === 'Salary') {
                    html += `<div class="${colClass}"><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1.5">${key}</span>
                    <div class="relative flex items-center">
                        <span class="absolute left-3 text-wine/60 font-semibold text-sm select-none pointer-events-none">₹</span>
                        <input type="number" min="0" step="1" id="${safeId}" value="${val.replace(/"/g,'&quot;')}" placeholder="e.g. 25000" class="w-full bg-[#FAF8F5] pl-8 pr-3 py-3 md:py-2.5 border border-gold/30 rounded-xl text-[16px] md:text-[14px] text-wine focus:outline-none focus:border-wine/50">
                    </div></div>`;
                } else if (key === 'Skin Colour') {
                    html += `<div class="${colClass}"><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1.5">${key}</span>
                    <select id="${safeId}" class="w-full bg-[#FAF8F5] px-4 md:px-3 py-3 md:py-2.5 border border-gold/30 rounded-xl text-[16px] md:text-[14px] text-wine focus:outline-none focus:border-wine/50">
                        <option value="">Select skin colour</option>
                        <option value="Fair" ${val === 'Fair' ? 'selected' : ''}>Fair</option>
                        <option value="Wheatish" ${val === 'Wheatish' ? 'selected' : ''}>Wheatish</option>
                        <option value="Brown" ${val === 'Brown' ? 'selected' : ''}>Brown</option>
                    </select></div>`;
                } else if (key === 'Maslak' || key === 'Maslak / Religious Background') {
                    const maslakOptions = [
                        'Sunni',
                        'Deobandi',
                        'Ahle Hadees',
                        'Ahle Sunnat',
                        'Other',
                        'Prefer not to say',
                        'Wahabi'
                    ];
                    let optsHtml = '<option value="">— Select (optional) —</option>';
                    let valMatched = false;
                    maslakOptions.forEach(m => {
                        const sel = val.toLowerCase() === m.toLowerCase();
                        if (sel) valMatched = true;
                        optsHtml += `<option value="${m}" ${sel ? 'selected' : ''}>${m}</option>`;
                    });
                    if (val && !valMatched) {
                        optsHtml += `<option value="${val.replace(/"/g,'&quot;')}" selected>${val.replace(/"/g,'&quot;')}</option>`;
                    }
                    html += `<div class="${colClass}"><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1.5">${key}</span>
                    <select id="${safeId}" class="w-full bg-[#FAF8F5] px-4 md:px-3 py-3 md:py-2.5 border border-gold/30 rounded-xl text-[16px] md:text-[14px] text-wine focus:outline-none focus:border-wine/50">
                        ${optsHtml}
                    </select></div>`;
                } else if (key === 'Registering For') {
                    const regOptions = ['My Son', 'My Daughter', 'My Self'];
                    let optsHtml = '<option value="">— Select —</option>';
                    let valMatched = false;
                    regOptions.forEach(r => {
                        const sel = val.toLowerCase() === r.toLowerCase();
                        if (sel) valMatched = true;
                        optsHtml += `<option value="${r}" ${sel ? 'selected' : ''}>${r}</option>`;
                    });
                    if (val && !valMatched) {
                        optsHtml += `<option value="${val.replace(/"/g,'&quot;')}" selected>${val.replace(/"/g,'&quot;')}</option>`;
                    }
                    html += `<div class="${colClass}"><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1.5">${key}</span>
                    <select id="${safeId}" class="w-full bg-[#FAF8F5] px-4 md:px-3 py-3 md:py-2.5 border border-gold/30 rounded-xl text-[16px] md:text-[14px] text-wine focus:outline-none focus:border-wine/50">
                        ${optsHtml}
                    </select></div>`;
                } else {
                    html += `<div class="${colClass}"><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1.5">${key}</span>
                    <input type="text" id="${safeId}" value="${val.replace(/"/g,'&quot;')}" class="w-full bg-[#FAF8F5] px-4 md:px-3 py-3 md:py-2.5 border border-gold/30 rounded-xl text-[16px] md:text-[14px] text-wine focus:outline-none focus:border-wine/50"></div>`;
                }
            } else {
                let displayVal = val !== '' ? val : '—';
                if ((key === 'Salary (₹)' || key === 'Salary') && val !== '') {
                    displayVal = formatSalary(val) + ' / month';
                } else if (key === 'Skin Colour' && (!val || val === '—')) {
                    displayVal = 'Not Provided';
                }
                html += `<div class="${colClass}"><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1">${key}</span><span class="block text-[16px] md:text-[15px] text-wine font-medium break-words ${isFullWidth ? 'whitespace-pre-line leading-relaxed' : ''}">${displayVal}</span></div>`;
            }
        });
        html += `</div></div>`;
    });
    
    // Follow-up Info Block
    if (!isEditMode && p.followUpDate) {
        html += `<div class="mb-8"><h4 class="font-serif text-sm text-wine/60 font-bold tracking-widest mb-4 border-b border-gold/20 pb-2">FOLLOW-UP INFORMATION</h4>
            <div class="bg-purple-50 border border-purple-100 rounded-xl shadow-sm p-4 md:p-5">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
                    <div><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1">Date & Time</span><span class="block text-[16px] md:text-[14px] text-wine font-medium">${p.followUpDate} ${p.followUpTime || ''}</span></div>
                </div>
                <div><span class="block text-[10px] font-bold text-wine/40 uppercase tracking-widest mb-1">Note</span><span class="block text-[16px] md:text-[14px] text-wine font-medium break-words">${p.followUpNote || '—'}</span></div>
            </div>
        </div>`;
    }

    // Admin Notes Section
    if(!isEditMode) {
        let nHtml = '<div class="p-5 text-[15px] md:text-sm text-wine/50 italic">No notes added.</div>';
        if (p.notes && p.notes.length) {
            const indexedNotes = p.notes.map((n, originalIndex) => ({ note: n, originalIndex }));
            indexedNotes.reverse();
            
            nHtml = indexedNotes.map(({ note: n, originalIndex }) => {
                const escapedText = (n.text || '')
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;');
                const noteDate = n.date ? new Date(n.date).toLocaleString() : 'Date N/A';
                
                return `
                <div class="p-4 md:p-5 border-b border-gold/10 hover:bg-[#FAF8F5] transition">
                    <div class="flex items-start justify-between gap-3">
                        <div class="flex-1 min-w-0">
                            <span class="block text-[10px] font-bold text-wine/40 uppercase tracking-wider mb-1.5">${noteDate}</span>
                            <div class="text-[15px] md:text-sm text-wine/80 whitespace-pre-wrap break-words leading-relaxed">${escapedText}</div>
                        </div>
                        <div class="flex items-center gap-1.5 flex-shrink-0 pt-0.5">
                            <button onclick="editNote(${originalIndex})" class="px-2.5 py-1 text-[11px] font-bold uppercase rounded-lg border border-gold/30 text-wine hover:bg-white transition shadow-sm" title="Edit Note">EDIT</button>
                            <button onclick="deleteNote(${originalIndex})" class="px-2.5 py-1 text-[11px] font-bold uppercase rounded-lg border border-red-200 text-[#C9436B] hover:bg-red-50 transition shadow-sm" title="Delete Note">DELETE</button>
                        </div>
                    </div>
                </div>`;
            }).join('');
        }
        html += `<div class="mb-8"><h4 class="font-serif text-sm text-wine/60 font-bold tracking-widest mb-4 border-b border-gold/20 pb-2">ADMIN NOTES</h4>
            <div class="bg-white border border-gold/10 rounded-xl shadow-sm overflow-hidden">${nHtml}</div>
        </div>`;

        html += buildProfileShareHistoryHtml(p);
    }

    // Actions Header Configuration (Buttons in modal header)
    const actDiv = document.getElementById('modalActions');
    if(isEditMode) {
        actDiv.innerHTML = `<button onclick="isEditMode=false;renderProfileModal()" class="w-full sm:w-auto px-5 py-3.5 md:py-2.5 bg-[#FAF8F5] text-wine/60 border border-gold/20 rounded-xl md:rounded-lg text-[13px] md:text-[12px] uppercase font-bold transition hover:bg-white order-2 sm:order-1">Cancel</button><button onclick="saveProfile()" class="w-full sm:w-auto px-5 py-3.5 md:py-2.5 bg-wine text-cream rounded-xl md:rounded-lg text-[13px] md:text-[12px] uppercase font-bold shadow-md transition hover:bg-wine/90 order-1 sm:order-2">Save Changes</button>`;
    } else {
        actDiv.innerHTML = `
        <button onclick="isEditMode=true;renderProfileModal()" class="w-full sm:w-auto px-4 py-3.5 md:py-2.5 bg-[#FAF8F5] text-wine rounded-xl md:rounded-lg text-[13px] md:text-[11px] uppercase font-bold border border-gold/30 shadow-sm transition hover:bg-white">EDIT</button>
        <button onclick="promptStatus()" class="w-full sm:w-auto px-4 py-3.5 md:py-2.5 bg-wine text-cream rounded-xl md:rounded-lg text-[13px] md:text-[11px] uppercase font-bold shadow-sm transition hover:bg-wine/90">STATUS</button>
        <button onclick="promptNote()" class="col-span-2 sm:w-auto px-4 py-3.5 md:py-2.5 bg-[#FAF8F5] text-wine rounded-xl md:rounded-lg text-[13px] md:text-[11px] uppercase font-bold border border-gold/30 shadow-sm transition hover:bg-white">ADD NOTE</button>
        <button onclick="openDeleteQueryModal(activeProfileIndex)" class="w-full sm:w-auto px-4 py-3.5 md:py-2.5 bg-red-50 text-[#C9436B] hover:bg-red-100 rounded-xl md:rounded-lg text-[13px] md:text-[11px] uppercase font-bold border border-red-200/70 shadow-sm transition inline-flex items-center justify-center gap-1.5" title="Delete Query"><svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg><span>DELETE</span></button>
        <button onclick="closeModal()" class="hidden md:block px-4 py-2 bg-[#FAF8F5] text-wine/50 rounded-lg text-[11px] uppercase font-bold border border-gold/20 hover:bg-white transition">CLOSE</button>`;
    }
    
    document.getElementById('modalContent').innerHTML = html;
    loadModalPhoto(p);
}

async function loadModalPhoto(p) {
    const imgEl = document.getElementById('modalProfilePhoto');
    const placeholder = document.getElementById('modalPhotoPlaceholder');
    const statusText = document.getElementById('modalPhotoStatus');
    const viewBtn = document.getElementById('modalPhotoViewBtn');

    if (!imgEl) return;

    if (!p.photoUrl) {
        placeholder.textContent = 'Photo Not Available';
        statusText.textContent = 'No photo was uploaded.';
        return;
    }

    try {
        let path = p.photoUrl;
        if (path.includes('profile-photos/')) {
            path = path.split('profile-photos/')[1];
        }

        const { data, error } = await window.supabaseClient.storage.from('profile-photos').createSignedUrl(path, 3600);
        if (error) throw error;
        
        imgEl.src = data.signedUrl;
        imgEl.onload = () => {
            imgEl.classList.remove('hidden');
            placeholder.classList.add('hidden');
        };
        
        statusText.textContent = 'Securely loaded.';
        viewBtn.classList.remove('hidden');
        viewBtn.onclick = () => window.open(data.signedUrl, '_blank');
        
    } catch(err) {
        console.error("Error loading signed URL:", err);
        placeholder.textContent = 'Error Loading Photo';
        statusText.textContent = 'Failed to generate secure access token.';
    }
}

async function saveProfile() {
    const p = profiles[activeProfileIndex];
    let updateData = {};
    pFields.forEach(g => {
        g.f.forEach(f => {
            let el = document.getElementById('edit_' + f.replace(/[^a-zA-Z]/g, ''));
            if(el && fieldMapToDb[f]) {
                const val = el.value;
                p[f] = val;
                if (f === "Father's Occupation") p['Father Occupation'] = val;
                if (f === "Father Occupation") p["Father's Occupation"] = val;
                if (f === "Mother's Occupation") p['Mother Occupation'] = val;
                if (f === "Mother Occupation") p["Mother's Occupation"] = val;
                if (f === 'Maslak Preference') p['Religious Preference'] = val;
                if (f === 'Religious Preference') p['Maslak Preference'] = val;
                if (f === 'Maslak') p['Maslak / Religious Background'] = val;
                if (f === 'Maslak / Religious Background') p['Maslak'] = val;
                if (f === 'Surname / Biradari') p['Surname / Biradari'] = val;
                if (f === 'Email Address') p['Email Address'] = val;
                if (f === 'Native Place') {
                    p['Family Location'] = val;
                    updateData['native_place'] = val || null;
                    updateData['family_location'] = val || null;
                }
                if (f === 'Family Location') {
                    p['Native Place'] = val;
                    updateData['native_place'] = val || null;
                    updateData['family_location'] = val || null;
                }

                if (['Age', 'Brothers', 'Sisters'].includes(f)) {
                    const trimmed = (val || '').trim();
                    if (trimmed === '') {
                        updateData[fieldMapToDb[f]] = null;
                        p[f] = '';
                    } else {
                        const n = parseInt(trimmed, 10);
                        const validNum = (!isNaN(n) && n >= 0) ? n : null;
                        updateData[fieldMapToDb[f]] = validNum;
                        p[f] = validNum !== null ? String(validNum) : '';
                    }
                } else if (f === 'Salary (₹)' || f === 'Salary') {
                    const trimmed = (val || '').trim();
                    if (trimmed === '') {
                        updateData['salary'] = null;
                        p['Salary'] = '';
                        p['Salary (₹)'] = '';
                    } else {
                        const cleanVal = trimmed.replace(/[₹,\s]/g, '');
                        const n = parseFloat(cleanVal);
                        const validNum = (!isNaN(n) && n >= 0) ? Math.round(n * 100) / 100 : null;
                        updateData['salary'] = validNum;
                        p['Salary'] = validNum !== null ? String(validNum) : '';
                        p['Salary (₹)'] = p['Salary'];
                    }
                } else if (f === 'State') {
                    const trimmed = (val || '').trim();
                    updateData['state'] = trimmed || null;
                    p['State'] = trimmed;
                } else if (f === 'Skin Colour') {
                    const trimmed = (val || '').trim();
                    const validColours = ['Fair', 'Wheatish', 'Brown'];
                    const finalVal = validColours.includes(trimmed) ? trimmed : null;
                    updateData['skin_colour'] = finalVal;
                    p['Skin Colour'] = finalVal || '';
                } else {
                    updateData[fieldMapToDb[f]] = val || null;
                }
            }
        });
    });
    
    const nowStr = new Date().toISOString();
    p.updatedAt = nowStr;
    updateData.updated_at = nowStr;
    
    try {
        let { error } = await window.supabaseClient.from('profiles').update(updateData).eq('id', p.id);
        if (error && error.message && error.message.includes('native_place')) {
            console.warn("Column native_place pending migration, saving to family_location:", error);
            delete updateData.native_place;
            const retryRes = await window.supabaseClient.from('profiles').update(updateData).eq('id', p.id);
            if (retryRes.error) throw retryRes.error;
        } else if (error) {
            throw error;
        }
        
        isEditMode = false;
        renderProfileModal();
        renderListView();
        showDialog('info', 'Profile Updated', 'Changes have been saved successfully.');
    } catch(err) {
        console.error(err);
        showDialog('info', 'Error', 'Failed to save changes.');
    }
}

function promptNote() {
    showDialog('info', 'Add Internal Note', 'Enter note for this profile:', async (val) => {
        const textVal = (val || '').trim();
        if(textVal) {
            const p = profiles[activeProfileIndex];
            if (!p) return;
            if (!Array.isArray(p.notes)) p.notes = [];
            const newNote = {
                id: 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
                text: textVal,
                date: new Date().toISOString()
            };
            const nowStr = new Date().toISOString();
            
            p.notes.push(newNote);
            p.updatedAt = nowStr;
            
            try {
                const { error } = await window.supabaseClient.from('profiles').update({
                    notes: p.notes,
                    updated_at: nowStr
                }).eq('id', p.id);
                
                if (error) throw error;
                
                renderProfileModal();
                renderListView();
            } catch(err) {
                console.error(err);
                showDialog('info', 'Error', 'Failed to add note.');
                p.notes.pop();
            }
        }
    }, true, 'textarea', [], '', 'Add Note', 'Cancel');
}

function editNote(idx) {
    const p = profiles[activeProfileIndex];
    if (!p || !p.notes || !p.notes[idx]) return;
    const currentNote = p.notes[idx];
    
    showDialog('info', 'Edit Internal Note', 'Update note for this profile:', async (val) => {
        const textVal = (val || '').trim();
        if (!textVal) {
            showDialog('info', 'Validation Error', 'Note content cannot be empty.');
            return;
        }
        
        const originalText = currentNote.text;
        currentNote.text = textVal;
        const nowStr = new Date().toISOString();
        p.updatedAt = nowStr;
        
        try {
            const { error } = await window.supabaseClient.from('profiles').update({
                notes: p.notes,
                updated_at: nowStr
            }).eq('id', p.id);
            
            if (error) throw error;
            
            renderProfileModal();
            renderListView();
        } catch(err) {
            console.error(err);
            currentNote.text = originalText;
            showDialog('info', 'Error', 'Failed to update note.');
        }
    }, true, 'textarea', [], currentNote.text || '', 'Save Note', 'Cancel');
}

function deleteNote(idx) {
    const p = profiles[activeProfileIndex];
    if (!p || !p.notes || !p.notes[idx]) return;
    
    showDialog('danger', 'Delete Note', 'Are you sure you want to delete this note? This action cannot be undone.', async () => {
        const deletedNote = p.notes.splice(idx, 1)[0];
        const nowStr = new Date().toISOString();
        p.updatedAt = nowStr;
        
        try {
            const { error } = await window.supabaseClient.from('profiles').update({
                notes: p.notes,
                updated_at: nowStr
            }).eq('id', p.id);
            
            if (error) throw error;
            
            renderProfileModal();
            renderListView();
        } catch(err) {
            console.error(err);
            p.notes.splice(idx, 0, deletedNote);
            showDialog('info', 'Error', 'Failed to delete note.');
        }
    }, false, 'textarea', [], '', 'Delete', 'Cancel');
}

const EXPORT_SEGMENT_RULES = {
    All: { label: 'All', match: () => true },
    Male: { label: 'Male', match: p => p.Gender === 'Male' },
    Female: { label: 'Female', match: p => p.Gender === 'Female' },
    New: { label: 'Pending', match: p => p.status === 'New' },
    Pending: { label: 'Pending', match: p => p.status === 'New' },
    Reviewed: { label: 'Reviewed', match: p => p.status === 'Reviewed' },
    Shortlisted: { label: 'Shortlisted', match: p => p.status === 'Shortlisted' },
    Contacted: { label: 'Contacted', match: p => p.status === 'Contacted' },
    'Follow Up': { label: 'Follow-Up', match: p => p.status === 'Follow Up' },
    followup: { label: 'Follow-Up', match: p => p.status === 'Follow Up' },
    Closed: { label: 'Closed', match: p => (p.status || '').trim().toLowerCase() === 'closed' },
    closed: { label: 'Closed', match: p => (p.status || '').trim().toLowerCase() === 'closed' }
};

function getProfilesBySegment(segment) {
    const key = segment || 'All';
    const rule = EXPORT_SEGMENT_RULES[key];
    if (rule) {
        return { label: rule.label, records: profiles.filter(rule.match) };
    }
    return { label: String(key), records: profiles.filter(p => p.status === key) };
}

// Unified CSV Export for Dedicated Export Center & Quick Actions
function exportCSV(segment) {
    const { label, records } = getProfilesBySegment(segment);
    if (records.length === 0) {
        return showDialog(
            'info',
            'Nothing to Export',
            'No records available to export.',
            null,
            false,
            'textarea',
            [],
            '',
            'OK',
            'Close'
        );
    }

    const filename = `noor-e-nikah-${sanitizeFilename(label)}-profiles-${getTodayDate()}.csv`;
    exportValidatedProfileCollection(records, records.length, label, filename, true);
}

function initExportView() {
    updateExportViewCounts();
}

function updateExportViewCounts() {
    const allCount = getProfilesBySegment('All').records.length;
    const maleCount = getProfilesBySegment('Male').records.length;
    const femaleCount = getProfilesBySegment('Female').records.length;
    const pendingCount = getProfilesBySegment('New').records.length;
    const reviewedCount = getProfilesBySegment('Reviewed').records.length;
    const shortlistedCount = getProfilesBySegment('Shortlisted').records.length;
    const contactedCount = getProfilesBySegment('Contacted').records.length;
    const followupCount = getProfilesBySegment('Follow Up').records.length;
    const closedCount = getProfilesBySegment('Closed').records.length;
    const selCount = (typeof selectedProfileIds !== 'undefined' && selectedProfileIds) ? selectedProfileIds.size : 0;
    const fltCount = typeof getFilteredProfiles === 'function' ? getFilteredProfiles().length : allCount;

    const setEl = (id, count) => {
        const el = document.getElementById(id);
        if (el) el.innerText = count;
    };

    setEl('exportCardCountAll', allCount);
    setEl('exportCardCountMale', maleCount);
    setEl('exportCardCountFemale', femaleCount);
    setEl('exportCardCountPending', pendingCount);
    setEl('exportCardCountReviewed', reviewedCount);
    setEl('exportCardCountShortlisted', shortlistedCount);
    setEl('exportCardCountContacted', contactedCount);
    setEl('exportCardCountFollowUp', followupCount);
    setEl('exportCardCountClosed', closedCount);
    setEl('exportCardCountSelected', selCount);
    setEl('exportCardCountFiltered', fltCount);
}

// ============================================================================
// PAID ₹99 & NIKAH DONE WORKFLOWS
// ============================================================================
window.allConfirmedPairs = window.allConfirmedPairs || [];

async function toggleProfilePaid99(idx, isChecked) {
    const p = profiles[idx];
    if (!p) return;

    const checkboxEl = document.getElementById('profilePaid99Checkbox');
    const prevVal = Boolean(p.isPaid99);
    const nextVal = Boolean(isChecked);
    const nowStr = new Date().toISOString();

    if (checkboxEl) checkboxEl.disabled = true;

    try {
        if (window.supabaseClient && typeof window.supabaseClient.from === 'function') {
            const { error } = await window.supabaseClient
                .from('profiles')
                .update({ is_paid_99: nextVal, updated_at: nowStr })
                .eq('id', p.id);
            if (error) throw error;
        }

        p.isPaid99 = nextVal;
        p.updatedAt = nowStr;

        updateSidebarBadges();
        renderListView();
        if (currentView === 'paid99') renderPaid99View();
        if (!document.getElementById('profileModal').classList.contains('hidden')) {
            renderProfileModal();
        }
        showAdminNotification(
            `${nextVal ? 'Marked Paid ₹99' : 'Unmarked Paid ₹99'} for ${p['Full Name'] || p.profileId} (status remains "${p.status}")`,
            'success'
        );
    } catch (err) {
        console.error('[Admin] Failed to update is_paid_99:', err);
        p.isPaid99 = prevVal;
        if (checkboxEl) {
            checkboxEl.checked = prevVal;
            checkboxEl.disabled = false;
        }
        showDialog('warning', 'Update Failed', 'Failed to update Paid ₹99 status in Supabase. Please retry.');
    }
}
window.toggleProfilePaid99 = toggleProfilePaid99;

function getPaid99SearchTerm() {
    const el = document.getElementById('paid99SearchInput');
    return el ? String(el.value || '').trim().toLowerCase() : '';
}

function filterPaid99View(val) {
    const clearBtn = document.getElementById('paid99SearchClearBtn');
    if (clearBtn) clearBtn.classList.toggle('hidden', !String(val || '').trim());
    renderPaid99View();
}
window.filterPaid99View = filterPaid99View;

function clearPaid99Search() {
    const el = document.getElementById('paid99SearchInput');
    if (el) el.value = '';
    const clearBtn = document.getElementById('paid99SearchClearBtn');
    if (clearBtn) clearBtn.classList.add('hidden');
    renderPaid99View();
}
window.clearPaid99Search = clearPaid99Search;

function resetPaid99Filters() {
    const searchEl = document.getElementById('paid99SearchInput');
    if (searchEl) searchEl.value = '';
    const statusEl = document.getElementById('paid99StatusFilter');
    if (statusEl) statusEl.value = 'All';
    const clearBtn = document.getElementById('paid99SearchClearBtn');
    if (clearBtn) clearBtn.classList.add('hidden');
    renderPaid99View();
}
window.resetPaid99Filters = resetPaid99Filters;

function renderPaid99View() {
    const container = document.getElementById('paid99CardsContainer');
    const countBadge = document.getElementById('paid99HeaderCount');
    const paidProfiles = profiles.filter(p => p && p.isPaid99 === true);
    const statusEl = document.getElementById('paid99StatusFilter');
    const statusFilter = statusEl ? String(statusEl.value || 'All').trim() : 'All';

    if (!container) return;

    const q = getPaid99SearchTerm();
    const filtered = paidProfiles.filter(p => {
        if (statusFilter !== 'All') {
            const pStatusNorm = String(p.status || '').trim().toLowerCase();
            if (pStatusNorm !== statusFilter.toLowerCase()) return false;
        }
        if (!q) return true;
        const name = String(p['Full Name'] || p.full_name || '').toLowerCase();
        const pid = String(p.profileId || p.profile_id || '').toLowerCase();
        const phone = String(p.Mobile || p.mobile || p['WhatsApp Number'] || '').toLowerCase();
        const city = String(p.City || p.city || '').toLowerCase();
        const state = String(p.State || p.state || '').toLowerCase();
        const status = String(p.status || '').toLowerCase();
        return name.includes(q) || pid.includes(q) || phone.includes(q) || city.includes(q) || state.includes(q) || status.includes(q);
    });

    if (countBadge) {
        const isSubFiltered = Boolean(q) || statusFilter !== 'All';
        countBadge.textContent = isSubFiltered
            ? `${filtered.length} of ${paidProfiles.length} Paid`
            : `${paidProfiles.length} Paid`;
    }

    if (filtered.length === 0) {
        const hasAnyPaid = paidProfiles.length > 0;
        container.innerHTML = `
            <div class="col-span-full bg-white border border-dashed border-gold/30 rounded-2xl p-10 text-center text-wine/60 space-y-2.5">
                <p class="font-serif text-lg font-semibold text-wine">${hasAnyPaid ? 'No matching Paid ₹99 candidates found' : 'No Paid ₹99 candidates recorded yet'}</p>
                <p class="text-xs text-wine/60 max-w-md mx-auto">${hasAnyPaid ? 'Try clearing the search query or changing the status filter.' : 'Open any candidate Profile Details modal and tick the Paid ₹99 checkbox to track fee payments here.'}</p>
                ${hasAnyPaid ? '<button type="button" onclick="resetPaid99Filters()" class="min-h-[44px] px-4 py-2 bg-wine text-cream rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-burg transition">Reset Filters</button>' : ''}
            </div>
        `;
        return;
    }

    container.innerHTML = filtered.map(p => {
        const idx = profiles.indexOf(p);
        const name = escapeHtml(p['Full Name'] || p.full_name || 'Candidate');
        const pid = escapeHtml(p.profileId || p.profile_id || '—');
        const genderAge = `${escapeHtml(p.Gender || '—')} • ${escapeHtml(p.Age || '—')} yrs`;
        const location = escapeHtml(p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—'));
        const phone = escapeHtml(p.Mobile || p['WhatsApp Number'] || '—');
        const regDate = escapeHtml((p.createdAt || p.created_at || '').split('T')[0] || '—');

        return `
            <div class="bg-white rounded-2xl border border-emerald-200/80 shadow-sm p-4 sm:p-5 flex flex-col justify-between gap-3 hover:shadow-md transition">
                <div class="space-y-2.5">
                    <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <h4 class="font-serif font-bold text-wine text-lg leading-tight truncate">${name}</h4>
                            <p class="font-mono text-xs font-semibold text-wine/60 mt-0.5">${pid}</p>
                        </div>
                        <div class="shrink-0">${getStatusBadge(p)}</div>
                    </div>
                    <div class="grid grid-cols-2 gap-2 pt-2 border-t border-gold/15 text-xs text-wine/80">
                        <div>
                            <span class="block text-[10px] font-bold uppercase text-wine/45">Gender / Age</span>
                            <span>${genderAge}</span>
                        </div>
                        <div>
                            <span class="block text-[10px] font-bold uppercase text-wine/45">Phone</span>
                            <span class="font-mono">${phone}</span>
                        </div>
                        <div>
                            <span class="block text-[10px] font-bold uppercase text-wine/45">Location</span>
                            <span class="truncate block">${location}</span>
                        </div>
                        <div>
                            <span class="block text-[10px] font-bold uppercase text-wine/45">Registered</span>
                            <span>${regDate}</span>
                        </div>
                    </div>
                </div>
                <button type="button" onclick="viewProfile(${idx})" class="w-full min-h-[44px] py-2.5 px-4 bg-[#FAF8F5] hover:bg-gold/15 border border-gold/30 rounded-xl text-xs font-bold uppercase tracking-wider text-wine transition">
                    Open Profile Details
                </button>
            </div>
        `;
    }).join('');
}
window.renderPaid99View = renderPaid99View;

async function fetchAllConfirmedPairsForAdmin() {
    let list = [];
    try {
        if (typeof PairWorkflowService !== 'undefined' && PairWorkflowService && typeof PairWorkflowService.getPairs === 'function') {
            list = await PairWorkflowService.getPairs('All');
        } else if (!window.IS_MOCK_PREVIEW && window.supabaseClient && typeof window.supabaseClient.rpc === 'function') {
            const { data, error } = await window.supabaseClient.rpc('admin_get_pairs', { p_status: 'All' });
            if (!error && Array.isArray(data)) {
                list = data;
            }
        } else if (window.IS_MOCK_PREVIEW) {
            try {
                const raw = localStorage.getItem('noor_confirmed_pairs');
                const parsed = raw ? JSON.parse(raw) : [];
                list = Array.isArray(parsed) ? parsed : [];
            } catch (e) {}
        }
    } catch (err) {
        console.warn('[Admin] Could not load confirmed pairs:', err);
    }
    window.allConfirmedPairs = Array.isArray(list) ? list : [];
    return window.allConfirmedPairs;
}
window.fetchAllConfirmedPairsForAdmin = fetchAllConfirmedPairsForAdmin;

function getNikahDoneSearchTerm() {
    const el = document.getElementById('nikahDoneSearchInput');
    return el ? String(el.value || '').trim().toLowerCase() : '';
}

function filterNikahDoneView(val) {
    const clearBtn = document.getElementById('nikahDoneSearchClearBtn');
    if (clearBtn) clearBtn.classList.toggle('hidden', !String(val || '').trim());
    renderNikahDoneView();
}
window.filterNikahDoneView = filterNikahDoneView;

function clearNikahDoneSearch() {
    const el = document.getElementById('nikahDoneSearchInput');
    if (el) el.value = '';
    const clearBtn = document.getElementById('nikahDoneSearchClearBtn');
    if (clearBtn) clearBtn.classList.add('hidden');
    renderNikahDoneView();
}
window.clearNikahDoneSearch = clearNikahDoneSearch;

async function refreshNikahDoneView() {
    await fetchAllConfirmedPairsForAdmin();
    updateSidebarBadges();
    renderNikahDoneView();
}
window.refreshNikahDoneView = refreshNikahDoneView;

function openProfileByIdForNikah(profileId) {
    const normPid = String(profileId || '').trim();
    const idx = profiles.findIndex(p => String(p.profileId || p.profile_id || '').trim() === normPid);
    if (idx !== -1) {
        viewProfile(idx);
        return;
    }
    if (typeof viewMatchingProfileModal === 'function') {
        viewMatchingProfileModal(normPid);
        return;
    }
    showDialog('info', 'Profile Not Loaded', `Profile ${normPid} could not be opened in the current list.`);
}
window.openProfileByIdForNikah = openProfileByIdForNikah;

function renderNikahDoneView() {
    const pairsContainer = document.getElementById('nikahDonePairsContainer');
    const standaloneSection = document.getElementById('nikahDoneStandaloneSection');
    const standaloneContainer = document.getElementById('nikahDoneStandaloneContainer');
    const headerCount = document.getElementById('nikahDoneHeaderCount');
    const couplesBadge = document.getElementById('nikahDoneCouplesBadge');
    const standaloneBadge = document.getElementById('nikahDoneStandaloneBadge');

    const rawPairs = Array.isArray(window.allConfirmedPairs) ? window.allConfirmedPairs : [];
    const nikahPairs = rawPairs.filter(pair => String(pair.status || '').trim().toLowerCase() === 'nikah done');

    const pairedProfileIds = new Set();
    nikahPairs.forEach(pair => {
        const bId = String(pair.bride_profile_id || (pair.bride && (pair.bride.profile_id || pair.bride.profileId)) || '').trim();
        const gId = String(pair.groom_profile_id || (pair.groom && (pair.groom.profile_id || pair.groom.profileId)) || '').trim();
        if (bId) pairedProfileIds.add(bId);
        if (gId) pairedProfileIds.add(gId);
    });

    const standaloneProfiles = profiles.filter(p => {
        const st = String(p.status || '').trim().toLowerCase();
        const pid = String(p.profileId || p.profile_id || '').trim();
        return st === 'nikah done' && !pairedProfileIds.has(pid);
    });

    if (headerCount) {
        headerCount.textContent = standaloneProfiles.length > 0
            ? `${nikahPairs.length} Couple${nikahPairs.length === 1 ? '' : 's'} • ${standaloneProfiles.length} Other`
            : `${nikahPairs.length} Couple${nikahPairs.length === 1 ? '' : 's'}`;
    }
    if (couplesBadge) couplesBadge.textContent = `${nikahPairs.length} Couple${nikahPairs.length === 1 ? '' : 's'}`;
    if (standaloneBadge) standaloneBadge.textContent = `${standaloneProfiles.length} Profile${standaloneProfiles.length === 1 ? '' : 's'}`;

    const q = getNikahDoneSearchTerm();
    const typeEl = document.getElementById('nikahDoneTypeFilter');
    const typeFilter = typeEl ? String(typeEl.value || 'all').trim().toLowerCase() : 'all';

    const filteredPairs = typeFilter === 'standalone' ? [] : nikahPairs.filter(pair => {
        if (!q) return true;
        const bId = String(pair.bride_profile_id || (pair.bride && pair.bride.profile_id) || '').toLowerCase();
        const gId = String(pair.groom_profile_id || (pair.groom && pair.groom.profile_id) || '').toLowerCase();
        const bName = String((pair.bride && pair.bride.full_name) || '').toLowerCase();
        const gName = String((pair.groom && pair.groom.full_name) || '').toLowerCase();
        const bCity = String((pair.bride && pair.bride.city) || '').toLowerCase();
        const gCity = String((pair.groom && pair.groom.city) || '').toLowerCase();
        const bState = String((pair.bride && pair.bride.state) || '').toLowerCase();
        const gState = String((pair.groom && pair.groom.state) || '').toLowerCase();
        const nikahDate = String(pair.nikah_date || '').toLowerCase();
        const notes = String(pair.admin_notes || '').toLowerCase();
        return bId.includes(q) || gId.includes(q) || bName.includes(q) || gName.includes(q) || bCity.includes(q) || gCity.includes(q) || bState.includes(q) || gState.includes(q) || nikahDate.includes(q) || notes.includes(q);
    });

    const filteredStandalone = typeFilter === 'couples' ? [] : standaloneProfiles.filter(p => {
        if (!q) return true;
        const name = String(p['Full Name'] || p.full_name || '').toLowerCase();
        const pid = String(p.profileId || p.profile_id || '').toLowerCase();
        const phone = String(p.Mobile || p.mobile || '').toLowerCase();
        const city = String(p.City || p.city || '').toLowerCase();
        const state = String(p.State || p.state || '').toLowerCase();
        return name.includes(q) || pid.includes(q) || phone.includes(q) || city.includes(q) || state.includes(q);
    });

    const couplesSection = pairsContainer ? pairsContainer.parentElement : null;
    if (couplesSection) {
        couplesSection.classList.toggle('hidden', typeFilter === 'standalone');
    }

    if (pairsContainer) {
        if (filteredPairs.length === 0) {
            pairsContainer.innerHTML = `
                <div class="col-span-full bg-white border border-dashed border-emerald-300/80 rounded-2xl p-8 text-center text-wine/60 space-y-1.5">
                    <p class="font-serif text-lg font-semibold text-wine">${q ? 'No matching Nikah Done couples found' : 'No Married Couples Marked Yet'}</p>
                    <p class="text-xs text-wine/60 max-w-md mx-auto">${q ? 'Try a different Groom/Bride name or Profile ID.' : 'Go to Active Confirmed Pairs and click "Mark Nikah Done" on a confirmed couple.'}</p>
                </div>
            `;
        } else {
            pairsContainer.innerHTML = filteredPairs.map(pair => {
                const bId = escapeHtml(pair.bride_profile_id || (pair.bride && pair.bride.profile_id) || '—');
                const gId = escapeHtml(pair.groom_profile_id || (pair.groom && pair.groom.profile_id) || '—');
                const bObj = profiles.find(p => String(p.profileId || p.profile_id || '').trim() === String(pair.bride_profile_id || (pair.bride && pair.bride.profile_id) || '').trim()) || {};
                const gObj = profiles.find(p => String(p.profileId || p.profile_id || '').trim() === String(pair.groom_profile_id || (pair.groom && pair.groom.profile_id) || '').trim()) || {};
                const bName = escapeHtml((pair.bride && pair.bride.full_name) || bObj['Full Name'] || 'Bride');
                const gName = escapeHtml((pair.groom && pair.groom.full_name) || gObj['Full Name'] || 'Groom');
                const bCity = escapeHtml((pair.bride && pair.bride.city) || bObj.City || '—');
                const gCity = escapeHtml((pair.groom && pair.groom.city) || gObj.City || '—');
                const bAge = escapeHtml((pair.bride && pair.bride.age) || bObj.Age || '—');
                const gAge = escapeHtml((pair.groom && pair.groom.age) || gObj.Age || '—');
                const nikahDateRaw = pair.nikah_date || (pair.updated_at ? pair.updated_at.split('T')[0] : '');
                const nikahDateDisplay = nikahDateRaw
                    ? new Date(nikahDateRaw + (nikahDateRaw.includes('T') ? '' : 'T00:00:00')).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })
                    : '—';
                const notesHtml = pair.admin_notes ? `<p class="text-xs text-wine/75 bg-[#FAF8F5] border border-gold/15 rounded-xl p-2.5">${escapeHtml(pair.admin_notes)}</p>` : '';

                return `
                    <div class="bg-white border border-emerald-300/80 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3.5">
                        <div class="space-y-3">
                            <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-emerald-100">
                                <span class="px-2.5 py-1 text-[11px] font-bold rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">💍 Nikah Done</span>
                                <span class="text-xs font-mono text-wine/65">Nikah Date: ${escapeHtml(nikahDateDisplay)}</span>
                            </div>
                            <div class="text-center py-2 px-3 rounded-xl bg-gradient-to-r from-blue-50/70 via-emerald-50/60 to-pink-50/70 border border-emerald-200/70">
                                <p class="font-serif font-bold text-wine text-sm sm:text-base break-words">${gName} <span class="font-mono text-xs text-wine/70">(${gId})</span> 💍 ${bName} <span class="font-mono text-xs text-wine/70">(${bId})</span></p>
                            </div>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div class="p-3 rounded-xl bg-blue-50/50 border border-blue-200/60 space-y-1">
                                    <div class="flex items-center justify-between">
                                        <span class="text-[10px] font-bold uppercase text-blue-700">Groom</span>
                                        <span class="font-mono text-[11px] font-semibold text-wine">${gId}</span>
                                    </div>
                                    <div class="font-serif font-bold text-wine text-sm truncate">${gName}</div>
                                    <div class="text-wine/65">${gAge} yrs • ${gCity}</div>
                                </div>
                                <div class="p-3 rounded-xl bg-pink-50/50 border border-pink-200/60 space-y-1">
                                    <div class="flex items-center justify-between">
                                        <span class="text-[10px] font-bold uppercase text-pink-700">Bride</span>
                                        <span class="font-mono text-[11px] font-semibold text-wine">${bId}</span>
                                    </div>
                                    <div class="font-serif font-bold text-wine text-sm truncate">${bName}</div>
                                    <div class="text-wine/65">${bAge} yrs • ${bCity}</div>
                                </div>
                            </div>
                            ${notesHtml}
                        </div>
                        <div class="pt-3 border-t border-gold/15 grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <button type="button" onclick="openProfileByIdForNikah('${gId}')" class="min-h-[44px] px-3 py-2 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-900 text-xs font-bold transition">View Groom</button>
                            <button type="button" onclick="openProfileByIdForNikah('${bId}')" class="min-h-[44px] px-3 py-2 rounded-xl border border-pink-200 bg-pink-50/70 hover:bg-pink-100 text-pink-900 text-xs font-bold transition">View Bride</button>
                            ${typeof viewBothProfilesModal === 'function'
                                ? `<button type="button" onclick="viewBothProfilesModal('${bId}', '${gId}')" class="min-h-[44px] px-3 py-2 rounded-xl border border-gold/30 bg-gold/10 hover:bg-gold/20 text-wine text-xs font-bold transition">Compare Both</button>`
                                : ''}
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    if (standaloneSection && standaloneContainer) {
        if (filteredStandalone.length === 0) {
            standaloneSection.classList.add('hidden');
            standaloneContainer.innerHTML = '';
        } else {
            standaloneSection.classList.remove('hidden');
            standaloneContainer.innerHTML = filteredStandalone.map(p => {
                const idx = profiles.indexOf(p);
                const name = escapeHtml(p['Full Name'] || p.full_name || 'Candidate');
                const pid = escapeHtml(p.profileId || p.profile_id || '—');
                const genderAge = `${escapeHtml(p.Gender || '—')} • ${escapeHtml(p.Age || '—')} yrs`;
                const city = escapeHtml(p.City ? (p.State ? `${p.City}, ${p.State}` : p.City) : (p.State || '—'));
                const phone = escapeHtml(p.Mobile || p['WhatsApp Number'] || '—');

                return `
                    <div class="bg-white rounded-2xl border border-emerald-200 shadow-sm p-4 flex flex-col justify-between gap-3">
                        <div class="space-y-2">
                            <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <h4 class="font-serif font-bold text-wine text-base truncate">${name}</h4>
                                    <p class="font-mono text-xs text-wine/60">${pid}</p>
                                </div>
                                <div class="shrink-0">${getStatusBadge(p)}</div>
                            </div>
                            <div class="text-xs text-wine/75 space-y-0.5 pt-1 border-t border-gold/10">
                                <div>${genderAge}</div>
                                <div class="truncate">${city} • <span class="font-mono">${phone}</span></div>
                            </div>
                        </div>
                        <button type="button" onclick="viewProfile(${idx})" class="w-full min-h-[44px] py-2 px-3 bg-[#FAF8F5] hover:bg-gold/15 border border-gold/30 rounded-xl text-xs font-bold uppercase text-wine transition">Open Profile</button>
                    </div>
                `;
            }).join('');
        }
    }
}
window.renderNikahDoneView = renderNikahDoneView;

async function markConfirmedPairNikahDone(pairId, brideId, groomId) {
    const bProfile = profiles.find(p => String(p.profileId || p.profile_id || '').trim() === String(brideId || '').trim());
    const gProfile = profiles.find(p => String(p.profileId || p.profile_id || '').trim() === String(groomId || '').trim());
    const bName = bProfile ? (bProfile['Full Name'] || bProfile.full_name || brideId) : brideId;
    const gName = gProfile ? (gProfile['Full Name'] || gProfile.full_name || groomId) : groomId;

    showDialog(
        'info',
        'Mark Nikah Done 💍',
        `Confirm Nikah Done for this couple?\n\n• Groom: ${gName} (${groomId})\n• Bride: ${bName} (${brideId})\n\nThis will mark the pair as "Nikah Done", move them to the Nikah Done section, update both profiles to "Nikah Done", and exclude both from AI Matching and WhatsApp Sharing.`,
        async () => {
            const nikahDateIst = (typeof getIstTodayDateString === 'function')
                ? getIstTodayDateString()
                : new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
            const nowIso = new Date().toISOString();

            try {
                if (!window.IS_MOCK_PREVIEW && window.supabaseClient && typeof window.supabaseClient.from === 'function') {
                    const { error: pairErr } = await window.supabaseClient
                        .from('confirmed_pairs')
                        .update({ status: 'Nikah Done', nikah_date: nikahDateIst, updated_at: nowIso })
                        .eq('id', pairId);
                    if (pairErr) throw pairErr;

                    const idsToUpdate = [brideId, groomId].filter(Boolean);
                    if (idsToUpdate.length > 0) {
                        const { error: profErr } = await window.supabaseClient
                            .from('profiles')
                            .update({ status: 'Nikah Done', updated_at: nowIso })
                            .in('profile_id', idsToUpdate);
                        if (profErr) throw profErr;
                    }
                } else if (typeof PairWorkflowService !== 'undefined' && PairWorkflowService && typeof PairWorkflowService.getLocalPairs === 'function') {
                    const local = PairWorkflowService.getLocalPairs();
                    const found = local.find(item => String(item.id) === String(pairId));
                    if (found) {
                        found.status = 'Nikah Done';
                        found.nikah_date = nikahDateIst;
                        found.updated_at = nowIso;
                        PairWorkflowService.saveLocalPairs(local);
                    }
                }

                // Update local in-memory caches immediately
                [bProfile, gProfile].forEach(prof => {
                    if (prof) {
                        prof.status = 'Nikah Done';
                        prof.updatedAt = nowIso;
                    }
                });

                if (Array.isArray(window.allConfirmedPairs)) {
                    const existing = window.allConfirmedPairs.find(item => String(item.id) === String(pairId));
                    if (existing) {
                        existing.status = 'Nikah Done';
                        existing.nikah_date = nikahDateIst;
                        existing.updated_at = nowIso;
                    } else {
                        await fetchAllConfirmedPairsForAdmin();
                    }
                } else {
                    await fetchAllConfirmedPairsForAdmin();
                }

                if (typeof refreshActivePairsCache === 'function') {
                    await refreshActivePairsCache();
                }
                if (typeof renderPairsList === 'function') {
                    await renderPairsList();
                }
                updateSidebarBadges();
                renderListView();
                if (currentView === 'dashboard') initDashboard();
                if (currentView === 'nikah-done') renderNikahDoneView();
                showAdminNotification(`Nikah Done recorded for ${gName} (${groomId}) 💍 ${bName} (${brideId}).`, 'success');
            } catch (err) {
                console.error('[Admin] Mark Nikah Done failed:', err);
                showDialog('warning', 'Update Failed', 'Could not mark Nikah Done in Supabase: ' + (err.message || err));
            }
        },
        false,
        'text',
        [],
        '',
        'Confirm Nikah Done 💍',
        'Cancel'
    );
}
window.markConfirmedPairNikahDone = markConfirmedPairNikahDone;

// Global exports for inline onclick and cross-module calls
window.exportCSV = exportCSV;
window.initExportView = initExportView;
window.updateExportViewCounts = updateExportViewCounts;

async function viewSupabasePhoto(path) {
    try {
        const { data, error } = await window.supabaseClient.storage.from('profile-photos').createSignedUrl(path, 3600);
        if (error) throw error;
        window.open(data.signedUrl, '_blank');
    } catch(err) {
        console.error(err);
        showDialog('warning', 'Error', 'Failed to load photo.');
    }
}
