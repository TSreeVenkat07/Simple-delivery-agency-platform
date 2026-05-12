// frontend/assets/js/admin.js
var API_BASE_URL = '/api';

// Initialize admin dashboard
document.addEventListener('DOMContentLoaded', function() {
    if (!checkAuth()) return;
    
    const user = JSON.parse(localStorage.getItem('user'));
    if (user.role !== 'admin') {
        window.location.href = '/login';
        return;
    }
    
    // Load initial data
    loadDashboardStats();
    loadRecentApplications();
    
    // Set up event listeners
    setupEventListeners();
});

// Setup event listeners
function setupEventListeners() {
    // Search functionality
    document.getElementById('searchPartners')?.addEventListener('input', debounce(searchPartners, 300));
    
    // Filter functionality
    document.getElementById('statusFilter')?.addEventListener('change', filterPartners);
    document.getElementById('verificationStatusFilter')?.addEventListener('change', filterDocuments);
}

// Navigation functions
function showSection(sectionName, element = null) {
    // Hide all sections
    document.querySelectorAll('.section').forEach(section => {
        section.classList.add('hidden');
    });
    
    // Show selected section
    const targetSection = document.getElementById(`${sectionName}-section`);
    if (targetSection) {
        targetSection.classList.remove('hidden');
    }
    
    // Update active nav item
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active', 'bg-purple-100', 'text-purple-700');
    });
    
    const activeNav = element ? element.closest('.nav-link') : null;
    if (activeNav) {
        activeNav.classList.add('active', 'bg-purple-100', 'text-purple-700');
    } else {
        // Backup if called via programmatic script fallback
        const genericQuery = document.querySelector(`.nav-link[onclick*="'${sectionName}'"]`);
        if (genericQuery) {
            genericQuery.classList.add('active', 'bg-purple-100', 'text-purple-700');
        }
    }
    
    // Load section specific data
    switch(sectionName) {
        case 'partners':
            loadAllPartners();
            break;
        case 'documents':
            loadPendingDocuments();
            break;
    }
}

// Load dashboard statistics
async function loadDashboardStats() {
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/dashboard`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            const result = await response.json();
            const stats = result.data;
            
            document.getElementById('totalPartners').textContent = stats.partners.general.total_partners;
            document.getElementById('pendingApprovals').textContent = stats.partners.general.pending_partners;
            document.getElementById('approvedPartners').textContent = stats.partners.general.approved_partners;
            document.getElementById('pendingDocuments').textContent = stats.documents.general.pending_documents;
        }
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

// Load recent applications
async function loadRecentApplications() {
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/partners?limit=5`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            displayRecentApplications(data.partners || []);
        }
    } catch (error) {
        console.error('Error loading recent applications:', error);
    }
}

// Display recent applications
function displayRecentApplications(partners) {
    const tbody = document.getElementById('recentApplications');
    
    if (partners.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                    <i class="fas fa-inbox text-4xl mb-4"></i>
                    <p>No recent applications found</p>
                </td>
            </tr>
        `;
        return;
    }
    
    tbody.innerHTML = partners.map(partner => `
        <tr class="hover:bg-gray-50 dark:hover:bg-gray-700">
            <td class="px-6 py-4 whitespace-nowrap">
                <div class="flex items-center">
                    <div class="w-10 h-10 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center text-white font-semibold">
                        ${escapeHTML(partner.full_name).charAt(0)}
                    </div>
                    <div class="ml-4">
                        <div class="text-sm font-medium text-gray-900 dark:text-white">${escapeHTML(partner.full_name)}</div>
                        <div class="text-sm text-gray-500 dark:text-gray-400">${escapeHTML(partner.user_email)}</div>
                    </div>
                </div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm text-gray-900 dark:text-white">${escapeHTML(partner.vehicle_type)}</div>
                <div class="text-sm text-gray-500 dark:text-gray-400">${escapeHTML(partner.vehicle_number || 'N/A')}</div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
                <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusBadgeClass(partner.status)}">
                    ${partner.status.charAt(0).toUpperCase() + partner.status.slice(1)}
                </span>
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                ${new Date(partner.created_at).toLocaleDateString()}
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm font-medium">
                <button onclick="viewPartner(${partner.id})" class="text-indigo-600 hover:text-indigo-900 mr-3">
                    <i class="fas fa-eye"></i>
                </button>
                ${partner.status === 'pending' ? `
                <button onclick="updatePartnerStatus(${partner.id}, 'approved')" class="text-green-600 hover:text-green-900 mr-3" title="Approve">
                    <i class="fas fa-check"></i>
                </button>
                <button onclick="updatePartnerStatus(${partner.id}, 'rejected')" class="text-red-600 hover:text-red-900" title="Reject">
                    <i class="fas fa-times"></i>
                </button>
                ` : ''}
            </td>
        </tr>
    `).join('');
}

// Load all partners for partners section
async function loadAllPartners(status = '', search = '') {
    const token = localStorage.getItem('token');
    let url = `${API_BASE_URL}/admin/partners?`;
    if (status) url += `status=${status}&`;
    if (search) url += `search=${search}&`;
    
    try {
        const response = await fetch(url, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            displayPartnersTable(data.partners || []);
        }
    } catch (error) {
        console.error('Error loading partners:', error);
    }
}

// Display partners table
function displayPartnersTable(partners) {
    const tbody = document.getElementById('partnersTable');
    
    if (partners.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                    <i class="fas fa-users text-4xl mb-4"></i>
                    <p>No partners found</p>
                </td>
            </tr>
        `;
        return;
    }
    
    tbody.innerHTML = partners.map(partner => `
        <tr class="hover:bg-gray-50 dark:hover:bg-gray-700">
            <td class="px-6 py-4 whitespace-nowrap">
                <div class="flex items-center">
                    <div class="w-12 h-12 bg-gradient-to-r from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-semibold">
                        ${escapeHTML(partner.full_name).charAt(0)}
                    </div>
                    <div class="ml-4">
                        <div class="text-sm font-medium text-gray-900 dark:text-white">${escapeHTML(partner.full_name)}</div>
                        <div class="text-sm text-gray-500 dark:text-gray-400">ID: ${partner.id}</div>
                    </div>
                </div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm text-gray-900 dark:text-white">${escapeHTML(partner.phone)}</div>
                <div class="text-sm text-gray-500 dark:text-gray-400">${escapeHTML(partner.email)}</div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
                <div class="text-sm text-gray-900 dark:text-white">${escapeHTML(partner.vehicle_type)}</div>
                <div class="text-sm text-gray-500 dark:text-gray-400">${escapeHTML(partner.vehicle_number || 'N/A')}</div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap">
                <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusBadgeClass(partner.status)}">
                    ${partner.status.charAt(0).toUpperCase() + partner.status.slice(1)}
                </span>
                <div class="text-xs text-gray-500 mt-1">
                    ${partner.verified_documents}/${partner.total_documents} docs verified
                </div>
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm font-medium">
                <div class="flex space-x-2">
                    <button onclick="viewPartner(${partner.id})" class="bg-blue-100 text-blue-600 hover:bg-blue-200 px-3 py-1 rounded-lg transition-colors">
                        <i class="fas fa-eye mr-1"></i>View
                    </button>
                    ${partner.status === 'pending' ? `
                        <button onclick="updatePartnerStatus(${partner.id}, 'approved')" class="bg-green-100 text-green-600 hover:bg-green-200 px-3 py-1 rounded-lg transition-colors">
                            <i class="fas fa-check mr-1"></i>Approve
                        </button>
                        <button onclick="updatePartnerStatus(${partner.id}, 'rejected')" class="bg-red-100 text-red-600 hover:bg-red-200 px-3 py-1 rounded-lg transition-colors">
                            <i class="fas fa-times mr-1"></i>Reject
                        </button>
                    ` : ''}
                </div>
            </td>
        </tr>
    `).join('');
}

// View partner details
async function viewPartner(partnerId) {
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/partners/${partnerId}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            showPartnerModal(data);
        }
    } catch (error) {
        console.error('Error loading partner details:', error);
        showNotification('Error loading partner details', 'error');
    }
}

// Show partner modal
function showPartnerModal(data) {
    const modal = document.getElementById('partnerModal');
    const content = document.getElementById('partnerModalContent');
    
    content.innerHTML = `
        <div class="grid md:grid-cols-2 gap-6">
            <div class="space-y-4">
                <h4 class="text-lg font-semibold text-gray-900 dark:text-white">Personal Information</h4>
                <div class="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg space-y-2">
                    <p><span class="font-medium">Full Name:</span> ${escapeHTML(data.partner.full_name)}</p>
                    <p><span class="font-medium">Phone:</span> ${escapeHTML(data.partner.phone)}</p>
                    <p><span class="font-medium">Email:</span> ${escapeHTML(data.partner.email)}</p>
                    <p><span class="font-medium">Date of Birth:</span> ${escapeHTML(data.partner.date_of_birth)}</p>
                    <p><span class="font-medium">City:</span> ${escapeHTML(data.partner.city)}, ${escapeHTML(data.partner.state)}</p>
                </div>
                
                <h4 class="text-lg font-semibold text-gray-900 dark:text-white">Vehicle Information</h4>
                <div class="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg space-y-2">
                    <p><span class="font-medium">Type:</span> ${escapeHTML(data.partner.vehicle_type)}</p>
                    <p><span class="font-medium">Number:</span> ${escapeHTML(data.partner.vehicle_number)}</p>
                </div>
            </div>
            
            <div class="space-y-4">
                <h4 class="text-lg font-semibold text-gray-900 dark:text-white">Documents Status</h4>
                <div class="space-y-2">
                    ${data.documents.map(doc => `
                        <div class="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                            <div class="flex items-center space-x-3">
                                <span class="font-medium">${formatDocumentType(doc.document_type)}</span>
                                <button onclick="openDocument('${doc.file_path.replace(/\\/g, '\\\\')}')" class="text-indigo-600 hover:text-indigo-900 transition-colors" title="View Document">
                                    <i class="fas fa-external-link-alt"></i>
                                </button>
                            </div>
                            <span class="px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadgeClass(doc.verification_status)}">
                                ${doc.verification_status}
                            </span>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
        
        <div class="mt-6 flex justify-end space-x-4">
            <button onclick="closePartnerModal()" class="px-6 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">
                Close
            </button>
            ${data.partner.status === 'pending' ? `
                <button onclick="updatePartnerStatus(${data.partner.id}, 'approved')" class="px-6 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600">
                    Approve Partner
                </button>
                <button onclick="updatePartnerStatus(${data.partner.id}, 'rejected')" class="px-6 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600">
                    Reject Partner
                </button>
            ` : ''}
        </div>
    `;
    
    modal.classList.remove('hidden');
}

// Close partner modal
function closePartnerModal() {
    document.getElementById('partnerModal').classList.add('hidden');
}

// Update partner status
async function updatePartnerStatus(partnerId, status) {
    const token = localStorage.getItem('token');
    
    let reason = null;
    if (status === 'rejected') {
        reason = prompt('Enter reason for rejection:');
        if (!reason) return; // Cancelled
    }
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/partners/${partnerId}/status`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status, reason })
        });
        
        if (response.ok) {
            showNotification(`Partner ${status} successfully!`, 'success');
            closePartnerModal();
            loadAllPartners();
            loadRecentApplications();
            loadDashboardStats();
        } else {
            const data = await response.json();
            showNotification(data.error || 'Failed to update status', 'error');
        }
    } catch (error) {
        console.error('Error updating partner status:', error);
        showNotification('Error updating partner status', 'error');
    }
}

// Load pending documents
async function loadPendingDocuments(status = 'pending') {
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/documents?verification_status=${status}`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            displayDocumentsGrid(data.documents || []);
        }
    } catch (error) {
        console.error('Error loading documents:', error);
    }
}

// Display documents grid
function displayDocumentsGrid(documents) {
    const grid = document.getElementById('documentsGrid');
    
    if (documents.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full text-center py-12">
                <div class="bg-gray-100 w-20 h-20 rounded-full mx-auto mb-6 flex items-center justify-center">
                    <i class="fas fa-check-circle text-gray-400 text-2xl"></i>
                </div>
                <h3 class="text-xl font-semibold text-gray-900">All caught up!</h3>
                <p class="text-gray-600">No pending documents to verify.</p>
            </div>
        `;
        return;
    }
    
    grid.innerHTML = documents.map(doc => `
        <div class="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
            <div class="p-4 border-b border-gray-100 flex justify-between items-center">
                <span class="text-sm font-semibold text-gray-900">${formatDocumentType(doc.document_type)}</span>
                <span class="px-2 py-1 text-xs font-bold rounded-full bg-yellow-100 text-yellow-800">Pending</span>
            </div>
            <div class="p-4">
                <div class="flex items-center mb-4">
                    <div class="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center text-purple-600 font-bold">
                        ${escapeHTML(doc.partner_name?.charAt(0) || 'P')}
                    </div>
                    <div class="ml-3">
                        <p class="text-sm font-medium text-gray-900">${escapeHTML(doc.partner_name || 'Partner')}</p>
                        <p class="text-xs text-gray-500">ID: ${doc.partner_id}</p>
                    </div>
                </div>
                <button onclick="openDocument('${doc.file_path.replace(/\\/g, '\\\\')}')" class="w-full mb-3 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 py-2 rounded-lg text-sm font-medium transition-colors">
                    <i class="fas fa-external-link-alt mr-2"></i>View Document
                </button>
                <div class="flex space-x-2">
                    <button onclick="verifyDocument(${doc.id}, 'verified')" class="flex-1 bg-green-500 text-white hover:bg-green-600 py-2 rounded-lg text-sm font-medium transition-colors">
                        Verify
                    </button>
                    <button onclick="verifyDocument(${doc.id}, 'rejected')" class="flex-1 bg-red-500 text-white hover:bg-red-600 py-2 rounded-lg text-sm font-medium transition-colors">
                        Reject
                    </button>
                </div>
            </div>
        </div>
    `).join('');
}

// Verify document
async function verifyDocument(documentId, status) {
    const token = localStorage.getItem('token');
    const remarks = status === 'rejected' ? prompt('Enter reason for rejection:') : 'Document verified';
    
    if (status === 'rejected' && !remarks) return;

    try {
        const response = await fetch(`${API_BASE_URL}/admin/documents/${documentId}/verify`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status, remarks })
        });
        
        if (response.ok) {
            showNotification(`Document ${status} successfully!`, 'success');
            loadPendingDocuments();
            loadDashboardStats();
        } else {
            const data = await response.json();
            showNotification(data.error || 'Failed to verify document', 'error');
        }
    } catch (error) {
        console.error('Error verifying document:', error);
        showNotification('Error verifying document', 'error');
    }
}

// Open document in new tab
function openDocument(path) {
    // Robust path mapping to handle varying server CWDs
    let url = path.replace(/\\/g, '/');
    if (url.startsWith('backend/')) {
        url = '/' + url.substring(8);
    } else if (!url.startsWith('/')) {
        url = '/' + url;
    }
    window.open(url, '_blank');
}

// Utility functions
function getStatusBadgeClass(status) {
    const classes = {
        pending: 'bg-yellow-100 text-yellow-800',
        verified: 'bg-blue-100 text-blue-800',
        approved: 'bg-green-100 text-green-800',
        rejected: 'bg-red-100 text-red-800'
    };
    return classes[status] || 'bg-gray-100 text-gray-800';
}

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

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function searchPartners() {
    const query = document.getElementById('searchPartners').value;
    const status = document.getElementById('statusFilter').value;
    loadAllPartners(status, query);
}

function filterPartners() {
    const status = document.getElementById('statusFilter').value;
    const query = document.getElementById('searchPartners').value;
    loadAllPartners(status, query);
}

function filterDocuments() {
    const status = document.getElementById('verificationStatusFilter').value;
    loadPendingDocuments(status);
}

// Include utility functions from auth.js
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

function checkAuth() {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/login';
        return false;
    }
    return true;
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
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
