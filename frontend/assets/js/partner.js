// frontend/assets/js/partner.js
var API_BASE_URL = '/api';

// Check authentication on page load
document.addEventListener('DOMContentLoaded', function() {
    if (!checkAuth()) return;
    
    if (document.getElementById('onboardingForm')) {
        initializeOnboardingForm();
    }
    
    if (document.getElementById('partnerStatus') || document.getElementById('partnerDashboardRoot')) {
        loadPartnerStatus();
    }
});

// Initialize Onboarding Form
function initializeOnboardingForm() {
    const form = document.getElementById('onboardingForm');
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const formData = new FormData(form);
        const token = localStorage.getItem('token');
        
        showLoading(true);
        
        try {
            const response = await fetch(`${API_BASE_URL}/partners/apply`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });
            
            const data = await response.json();
            
            if (response.ok) {
                showNotification('Application submitted successfully!', 'success');
                setTimeout(() => {
                    window.location.href = '/partner-dashboard';
                }, 2000);
            } else {
                showNotification(data.error || 'Application submission failed', 'error');
            }
        } catch (error) {
            console.error('Application submission error:', error);
            showNotification('Network error. Please try again.', 'error');
        } finally {
            showLoading(false);
        }
    });
    
    // File upload preview
    const fileInputs = form.querySelectorAll('input[type="file"]');
    fileInputs.forEach(input => {
        input.addEventListener('change', function() {
            const file = this.files[0];
            if (file) {
                // Show file name next to input
                let preview = this.parentNode.querySelector('.file-preview');
                if (!preview) {
                    preview = document.createElement('div');
                    preview.className = 'file-preview text-green-400 text-sm mt-1';
                    this.parentNode.appendChild(preview);
                }
                preview.innerHTML = `<i class="fas fa-check mr-1"></i>${file.name}`;
            }
        });
    });
}

// Load Partner Status
async function loadPartnerStatus() {
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_BASE_URL}/partners/status`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const data = await response.json();
        
        if (response.ok) {
            displayPartnerStatus(data);
        } else if (response.status === 404) {
            // Partner hasn't applied yet
            document.getElementById('partnerStatus').innerHTML = `
                <div class="text-center py-12">
                    <div class="bg-gradient-to-r from-purple-500 to-pink-500 w-24 h-24 rounded-full mx-auto mb-6 flex items-center justify-center">
                        <i class="fas fa-clipboard-list text-white text-3xl"></i>
                    </div>
                    <h2 class="text-2xl font-bold text-white mb-4">Complete Your Application</h2>
                    <p class="text-white/70 mb-8">Start your journey as a delivery partner by completing the onboarding process.</p>
                    <a href="/onboarding" class="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white px-8 py-3 rounded-xl transition-all duration-300 transform hover:scale-105">
                        Start Application
                    </a>
                </div>
            `;
        } else {
            showNotification(data.error || 'Failed to load status', 'error');
        }
    } catch (error) {
        console.error('Status fetch error:', error);
        showNotification('Network error. Please try again.', 'error');
    }
}

// Display Partner Status
function displayPartnerStatus(data) {
    const { partner, documents } = data;
    
    // Define configuration mapped by current state
    const statusConfig = {
        pending: { 
            pct: 65, badgeColor: 'yellow', badgeText: 'In Progress', 
            step2: 'in-progress', step3: 'pending', step4: 'pending'
        },
        verified: { 
            pct: 85, badgeColor: 'blue', badgeText: 'Verified', 
            step2: 'completed', step3: 'in-progress', step4: 'pending'
        },
        approved: { 
            pct: 100, badgeColor: 'green', badgeText: 'Active & Approved', 
            step2: 'completed', step3: 'completed', step4: 'completed' 
        },
        rejected: { 
            pct: 100, badgeColor: 'red', badgeText: 'Rejected', 
            step2: 'failed', step3: 'failed', step4: 'failed' 
        }
    };

    const config = statusConfig[partner.status] || statusConfig.pending;

    // Check if we are on the sophisticated dashboard page by looking for enhanced IDs
    const badgeEl = document.getElementById('statusBadge');
    if (badgeEl) {
        // UPDATE DYNAMIC DASHBOARD ELEMENTS
        badgeEl.textContent = config.badgeText;
        badgeEl.className = `bg-${config.badgeColor}-100 text-${config.badgeColor}-800 px-4 py-2 rounded-full font-semibold transition-colors`;

        const progressText = document.getElementById('progressText');
        if (progressText) progressText.textContent = `${config.pct}%`;

        const progressBar = document.getElementById('progressBar');
        if (progressBar) progressBar.style.width = `${config.pct}%`;

        // Update Step Cards (Step 1 is always submitted/completed)
        updateStepVisuals('stepCard2', config.step2, 'Documents Under Review', 'fa-file-alt');
        updateStepVisuals('stepCard3', config.step3, 'Verification', '3');
        updateStepVisuals('stepCard4', config.step4, 'Activation', '4');

        // TRANSFORM INTO FULL OPERATIONAL DASHBOARD IF APPROVED
        if (partner.status === 'approved') {
            const dashRoot = document.getElementById('partnerDashboardRoot');
            if (dashRoot) {
                const desc = dashRoot.querySelector('p.text-gray-600');
                if (desc) desc.textContent = "Congratulations! You are fully activated and ready to earn.";
            }

            const quickActions = document.getElementById('quickActionsContainer');
            if (quickActions) {
                const isOnline = partner.is_online === true;
                const dutyClass = isOnline 
                    ? "bg-gradient-to-br from-red-500 to-pink-600 text-white" 
                    : "bg-gradient-to-br from-green-500 to-emerald-600 text-white";
                const dutyIcon = isOnline ? "fa-toggle-off" : "fa-toggle-on";
                const dutyTitle = isOnline ? "Go Offline" : "Go Online";
                const dutySub = isOnline ? "End your current shift" : "Start accepting deliveries";
                const dutyBtn = isOnline ? "STOP WORKING" : "READY TO WORK";
                
                quickActions.innerHTML = `
                    <div onclick="toggleOnlineStatus()" class="${dutyClass} p-6 rounded-2xl shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group animate-slideInRight cursor-pointer">
                        <div class="flex items-center space-x-4 mb-4">
                            <div class="bg-white/20 w-12 h-12 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                                <i class="fas ${dutyIcon} text-2xl"></i>
                            </div>
                            <div>
                                <h3 class="text-lg font-bold">${dutyTitle}</h3>
                                <p class="text-sm text-white/80">${dutySub}</p>
                            </div>
                        </div>
                        <div class="w-full bg-white/20 text-center py-2 rounded-lg text-sm font-bold border border-white/30 backdrop-blur-sm flex items-center justify-center gap-2">
                            ${isOnline ? '<span class="w-2 h-2 bg-white rounded-full animate-ping"></span>' : ''}
                            ${dutyBtn}
                        </div>
                    </div>

                    <div onclick="viewEarnings()" class="bg-white/70 backdrop-blur-md p-6 rounded-2xl border border-white/20 shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group animate-slideInRight cursor-pointer" style="animation-delay: 0.2s;">
                        <div class="flex items-center space-x-4 mb-4">
                            <div class="bg-gradient-to-r from-yellow-500 to-orange-500 w-12 h-12 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                                <i class="fas fa-wallet text-white text-xl"></i>
                            </div>
                            <div>
                                <h3 class="text-lg font-semibold text-gray-900">Earnings</h3>
                                <p class="text-sm text-gray-600 font-bold text-green-600">₹${partner.balance || '0.00'}</p>
                            </div>
                        </div>
                        <div class="w-full bg-gray-100 text-center py-2 rounded-lg text-sm font-medium text-gray-600 group-hover:bg-gray-200">
                            VIEW DETAILS
                        </div>
                    </div>

                    <div onclick="viewHistory()" class="bg-white/70 backdrop-blur-md p-6 rounded-2xl border border-white/20 shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group animate-slideInRight cursor-pointer" style="animation-delay: 0.4s;">
                        <div class="flex items-center space-x-4 mb-4">
                            <div class="bg-gradient-to-r from-blue-500 to-indigo-500 w-12 h-12 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                                <i class="fas fa-history text-white text-xl"></i>
                            </div>
                            <div>
                                <h3 class="text-lg font-semibold text-gray-900">Recent Shifts</h3>
                                <p class="text-sm text-gray-600">Manage your history</p>
                            </div>
                        </div>
                        <div class="w-full bg-gray-100 text-center py-2 rounded-lg text-sm font-medium text-gray-600 group-hover:bg-gray-200">
                            VIEW HISTORY
                        </div>
                    </div>
                `;
            }
        }
        return;
    }

    // FALLBACK: For legacy view or other pages using simpler #partnerStatus container
    const statusContainer = document.getElementById('partnerStatus');
    if (!statusContainer) return;

    const simpleConfigMap = {
        pending: { color: 'yellow', icon: 'clock', text: 'Under Review' },
        verified: { color: 'blue', icon: 'check-circle', text: 'Verified' },
        approved: { color: 'green', icon: 'thumbs-up', text: 'Approved' },
        rejected: { color: 'red', icon: 'times-circle', text: 'Rejected' }
    };
    
    const sCfg = simpleConfigMap[partner.status] || simpleConfigMap.pending;
    
    statusContainer.innerHTML = `
        <div class="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 mb-6">
            <div class="flex items-center justify-between mb-6">
                <div>
                    <h2 class="text-2xl font-bold text-white mb-2">Application Status</h2>
                    <div class="flex items-center space-x-2">
                        <div class="w-3 h-3 bg-${sCfg.color}-500 rounded-full animate-pulse"></div>
                        <span class="text-${sCfg.color}-400 font-semibold">${sCfg.text}</span>
                    </div>
                </div>
                <div class="bg-${sCfg.color}-500 w-16 h-16 rounded-2xl flex items-center justify-center">
                    <i class="fas fa-${sCfg.icon} text-white text-2xl"></i>
                </div>
            </div>
            
            <div class="grid md:grid-cols-2 gap-6">
                <div class="space-y-3">
                    <div class="flex justify-between">
                        <span class="text-white/70">Name:</span>
                        <span class="text-white font-semibold">${escapeHTML(partner.full_name)}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-white/70">Phone:</span>
                        <span class="text-white font-semibold">${escapeHTML(partner.phone)}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-white/70">Vehicle:</span>
                        <span class="text-white font-semibold">${escapeHTML(partner.vehicle_type)} - ${escapeHTML(partner.vehicle_number)}</span>
                    </div>
                </div>
                <div class="space-y-3">
                    <div class="flex justify-between">
                        <span class="text-white/70">Applied:</span>
                        <span class="text-white font-semibold">${new Date(partner.created_at).toLocaleDateString()}</span>
                    </div>
                    <div class="flex justify-between">
                        <span class="text-white/70">City:</span>
                        <span class="text-white font-semibold">${escapeHTML(partner.city)}, ${escapeHTML(partner.state)}</span>
                    </div>
                </div>
            </div>
        </div>
        
        <div class="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20">
            <h3 class="text-xl font-bold text-white mb-4">Document Verification Status</h3>
            <div class="grid md:grid-cols-2 gap-4">
                ${documents.map(doc => {
                    const docConfig = simpleConfigMap[doc.verification_status] || simpleConfigMap.pending;
                    return `
                        <div class="bg-white/10 rounded-xl p-4 border border-white/20">
                            <div class="flex items-center justify-between mb-2">
                                <span class="text-white font-semibold">${formatDocumentType(doc.document_type)}</span>
                                <div class="flex items-center space-x-3">
                                    <button onclick="openDocument('${doc.file_path.replace(/\\/g, '\\\\')}')" class="text-white/70 hover:text-white transition-colors" title="View Document">
                                        <i class="fas fa-external-link-alt"></i>
                                    </button>
                                    <i class="fas fa-${docConfig.icon} text-${docConfig.color}-400"></i>
                                </div>
                            </div>
                            <div class="text-${docConfig.color}-400 text-sm">${docConfig.text}</div>
                            ${doc.admin_remarks ? `<div class="text-white/60 text-xs mt-1">${escapeHTML(doc.admin_remarks)}</div>` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

// Helper function to transition styling on specific card steps
function updateStepVisuals(cardId, statusState, title, defaultIcon) {
    const card = document.getElementById(cardId);
    if (!card) return;

    const iconContainer = card.querySelector('.status-icon');
    const titleContainer = card.querySelector('.status-title');
    const descContainer = card.querySelector('.status-desc');

    if (statusState === 'completed') {
        card.className = "flex items-center space-x-3 p-4 bg-green-50 rounded-lg transition-all";
        if (iconContainer) {
            iconContainer.className = "status-icon w-8 h-8 bg-green-500 rounded-full flex items-center justify-center";
            iconContainer.innerHTML = `<i class="fas fa-check text-white text-sm"></i>`;
        }
        if (titleContainer) titleContainer.className = "status-title font-semibold text-green-800";
        if (descContainer) descContainer.textContent = "Completed";
        if (descContainer) descContainer.className = "status-desc text-xs text-green-600";
    } 
    else if (statusState === 'in-progress') {
        card.className = "flex items-center space-x-3 p-4 bg-blue-50 rounded-lg transition-all shadow-sm ring-1 ring-blue-100";
        if (iconContainer) {
            iconContainer.className = "status-icon w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center animate-pulse";
            iconContainer.innerHTML = defaultIcon.length > 1 ? `<i class="fas ${defaultIcon} text-white text-sm"></i>` : `<span class="text-white text-sm font-bold">${defaultIcon}</span>`;
        }
        if (titleContainer) titleContainer.className = "status-title font-semibold text-blue-800";
        if (descContainer) descContainer.textContent = "In Progress";
        if (descContainer) descContainer.className = "status-desc text-xs text-blue-600";
    }
    else if (statusState === 'failed') {
        card.className = "flex items-center space-x-3 p-4 bg-red-50 rounded-lg transition-all";
        if (iconContainer) {
            iconContainer.className = "status-icon w-8 h-8 bg-red-500 rounded-full flex items-center justify-center";
            iconContainer.innerHTML = `<i class="fas fa-times text-white text-sm"></i>`;
        }
        if (titleContainer) titleContainer.className = "status-title font-semibold text-red-800";
        if (descContainer) descContainer.textContent = "Rejected";
        if (descContainer) descContainer.className = "status-desc text-xs text-red-600";
    }
    else { // pending
        card.className = "flex items-center space-x-3 p-4 bg-gray-50 rounded-lg transition-all opacity-75";
        if (iconContainer) {
            iconContainer.className = "status-icon w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center";
            iconContainer.innerHTML = defaultIcon.length > 1 ? `<i class="fas ${defaultIcon} text-white text-sm"></i>` : `<span class="text-white text-sm font-bold">${defaultIcon}</span>`;
        }
        if (titleContainer) titleContainer.className = "status-title font-semibold text-gray-700";
        if (descContainer) descContainer.textContent = "Pending";
        if (descContainer) descContainer.className = "status-desc text-xs text-gray-500";
    }
}

// Format document type for display
function formatDocumentType(type) {
    const types = {
        'aadhar_front': 'Aadhar Front',
        'aadhar_back': 'Aadhar Back',
        'license_front': 'License Front',
        'license_back': 'License Back',
        'photo': 'Profile Photo',
        'bank_passbook': 'Bank Passbook',
        'vehicle_rc': 'Vehicle RC'
    };
    return types[type] || type;
}

// Open document in new tab
function openDocument(path) {
    if (!path) return;
    // Robust path mapping to handle varying server CWDs
    let url = path.replace(/\\/g, '/');
    if (url.startsWith('backend/')) {
        url = '/' + url.substring(8);
    } else if (!url.startsWith('/')) {
        url = '/' + url;
    }
    window.open(url, '_blank');
}

// Utility functions (reuse from auth.js)
function showNotification(message, type = 'info') {
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) {
        existingNotification.remove();
    }
    
    const notification = document.createElement('div');
    notification.className = `notification fixed top-4 right-4 z-50 px-6 py-4 rounded-lg shadow-lg transition-all duration-300 transform translate-x-full`;
    
    let bgColor, textColor, icon;
    switch (type) {
        case 'success':
            bgColor = 'bg-green-500';
            textColor = 'text-white';
            icon = 'fas fa-check-circle';
            break;
        case 'error':
            bgColor = 'bg-red-500';
            textColor = 'text-white';
            icon = 'fas fa-exclamation-circle';
            break;
        case 'info':
            bgColor = 'bg-blue-500';
            textColor = 'text-white';
            icon = 'fas fa-info-circle';
            break;
        default:
            bgColor = 'bg-gray-500';
            textColor = 'text-white';
            icon = 'fas fa-bell';
    }
    
    notification.className += ` ${bgColor} ${textColor}`;
    notification.innerHTML = `
        <div class="flex items-center space-x-3">
            <i class="${icon}"></i>
            <span>${message}</span>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.classList.remove('translate-x-full');
    }, 100);
    
    setTimeout(() => {
        notification.classList.add('translate-x-full');
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 5000);
}

function showLoading(show) {
    let spinner = document.getElementById('loadingSpinner');
    if (!spinner) {
        spinner = document.createElement('div');
        spinner.id = 'loadingSpinner';
        spinner.className = 'fixed inset-0 bg-black/50 flex items-center justify-center z-50';
        spinner.innerHTML = `
            <div class="bg-white rounded-lg p-6 flex items-center space-x-3">
                <div class="animate-spin rounded-full h-6 w-6 border-b-2 border-purple-600"></div>
                <span class="text-gray-700">Processing...</span>
            </div>
        `;
        document.body.appendChild(spinner);
    }
    spinner.classList.toggle('hidden', !show);
}

function checkAuth() {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/login';
        return false;
    }
    return true;
}

function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Toggle Duty Online/Offline via Backend API
async function toggleOnlineStatus() {
    try {
        const token = localStorage.getItem('token');
        if (!token) {
            alert('Session expired. Please log in again.');
            window.location.href = '/login';
            return;
        }

        const response = await fetch('/api/partners/toggle-duty', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to toggle duty status');

        // Trigger a visual reload to render the updated state
        loadPartnerStatus();
        
        // Small notification snackbar could go here, using alert for instant feedback
        console.log(`State sync: ${data.is_online}`);

    } catch (error) {
        console.error('Toggle status error:', error);
        alert(error.message);
    }
}

async function viewEarnings() {
    try {
        const token = localStorage.getItem('token');
        const res = await fetch('/api/partners/earnings', { headers: { 'Authorization': `Bearer ${token}` }});
        const data = await res.json();

        const modalContent = `
            <div class="flex items-center justify-between mb-6">
                <h3 class="text-2xl font-bold flex items-center gap-2">
                    <i class="fas fa-wallet text-yellow-500"></i> Total Balance: ₹${data.balance || 0}
                </h3>
                <button onclick="closeLiveModal()" class="text-gray-500 hover:text-gray-900 text-xl">&times;</button>
            </div>
            <div class="overflow-y-auto max-h-96">
                <table class="w-full text-sm text-left">
                    <thead class="bg-gray-50 text-gray-700 font-bold">
                        <tr><th class="p-3">Date</th><th class="p-3">Description</th><th class="p-3">Amount</th></tr>
                    </thead>
                    <tbody>
                        ${data.history.map(row => `
                            <tr class="border-b">
                                <td class="p-3">${new Date(row.created_at).toLocaleDateString()}</td>
                                <td class="p-3 font-medium">${row.description}</td>
                                <td class="p-3 text-green-600 font-bold">+₹${parseFloat(row.amount).toFixed(2)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
        showLiveModal(modalContent);
    } catch (e) { alert('Failed to load earnings'); }
}

async function viewHistory() {
    try {
        const token = localStorage.getItem('token');
        const res = await fetch('/api/partners/history', { headers: { 'Authorization': `Bearer ${token}` }});
        const data = await res.json();

        const modalContent = `
            <div class="flex items-center justify-between mb-6">
                <h3 class="text-2xl font-bold flex items-center gap-2">
                    <i class="fas fa-history text-indigo-600"></i> Shift Log
                </h3>
                <button onclick="closeLiveModal()" class="text-gray-500 hover:text-gray-900 text-xl">&times;</button>
            </div>
            <div class="overflow-y-auto max-h-96">
                ${data.shifts.map(shift => `
                    <div class="bg-indigo-50 border-l-4 border-indigo-500 p-4 rounded mb-3 flex justify-between items-center">
                        <div>
                            <div class="font-bold text-indigo-900">${new Date(shift.start_time).toLocaleString()}</div>
                            <div class="text-xs text-indigo-600">Shift Duration: ${shift.end_time ? 'Completed' : 'Active'}</div>
                        </div>
                        <div class="text-right font-bold text-lg text-gray-900">
                            ₹${parseFloat(shift.earnings).toFixed(2)}
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
        showLiveModal(modalContent);
    } catch (e) { alert('Failed to load shift log'); }
}

function showLiveModal(innerContent) {
    let container = document.getElementById('customLiveModal');
    if (!container) {
        container = document.createElement('div');
        container.id = 'customLiveModal';
        container.className = 'fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center animate-fadeInScale';
        document.body.appendChild(container);
    }
    container.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-8 transform transition-all scale-100">
            ${innerContent}
        </div>
    `;
    container.style.display = 'flex';
}

function closeLiveModal() {
    const modal = document.getElementById('customLiveModal');
    if (modal) modal.style.display = 'none';
}
