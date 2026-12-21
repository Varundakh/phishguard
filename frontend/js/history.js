// PhishGuard - History JavaScript
// Scan history and search functionality

const API_BASE = '/api';
const ITEMS_PER_PAGE = 10;

let currentPage = 1;
let allScans = [];
let filteredScans = [];
let editingScanId = null;

// DOM Elements
const searchInput = document.getElementById('searchInput');
const riskFilter = document.getElementById('riskFilter');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');
const loadingState = document.getElementById('loadingState');
const emptyState = document.getElementById('emptyState');
const scansTableBody = document.getElementById('scansTableBody');
const paginationSection = document.getElementById('paginationSection');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const pageInfo = document.getElementById('pageInfo');
const scanEntryForm = document.getElementById('scanEntryForm');
const entryUrl = document.getElementById('entryUrl');
const entryNotes = document.getElementById('entryNotes');
const entryHeading = document.getElementById('entryHeading');
const saveEntryBtn = document.getElementById('saveEntryBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const entryStatus = document.getElementById('entryStatus');

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    loadScans();
    
    // Event listeners
    searchInput.addEventListener('input', filterScans);
    riskFilter.addEventListener('change', filterScans);
    clearHistoryBtn.addEventListener('click', deleteAllScans);
    prevBtn.addEventListener('click', () => goToPage(currentPage - 1));
    nextBtn.addEventListener('click', () => goToPage(currentPage + 1));
    scanEntryForm.addEventListener('submit', saveScan);
    cancelEditBtn.addEventListener('click', resetEntryForm);
    scansTableBody.addEventListener('click', handleScanAction);
});

// Load scans from API
async function loadScans() {
    try {
        showLoading();
        
        const response = await fetch(`${API_BASE}/scans?limit=100`);
        
        if (!response.ok) {
            throw new Error('Failed to load scans');
        }
        
        const data = await response.json();
        allScans = data.scans || [];
        for (let skip = allScans.length; skip < data.total; skip += 100) {
            const pageResponse = await fetch(`${API_BASE}/scans?skip=${skip}&limit=100`);
            if (!pageResponse.ok) {
                throw new Error('Failed to load all scan records');
            }
            const page = await pageResponse.json();
            allScans.push(...(page.scans || []));
        }
        filteredScans = [...allScans];
        
        currentPage = 1;
        displayScans();
        
    } catch (error) {
        console.error('Error loading scans:', error);
        showEmptyState();
    }
}

// Filter scans based on search and risk level
function filterScans() {
    const searchTerm = searchInput.value.toLowerCase();
    const riskLevel = riskFilter.value;
    
    filteredScans = allScans.filter(scan => {
        const matchesSearch = scan.url.toLowerCase().includes(searchTerm);
        const matchesNotes = (scan.analyst_notes || '').toLowerCase().includes(searchTerm);
        const matchesRisk = !riskLevel || scan.risk_level === riskLevel;
        return (matchesSearch || matchesNotes) && matchesRisk;
    });
    
    currentPage = 1;
    displayScans();
}

// Display scans in table
function displayScans() {
    if (filteredScans.length === 0) {
        showEmptyState();
        return;
    }
    
    hideEmpty();
    hideLoading();
    
    // Calculate pagination
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    const paginatedScans = filteredScans.slice(startIndex, endIndex);
    const totalPages = Math.ceil(filteredScans.length / ITEMS_PER_PAGE);
    
    // Clear table
    scansTableBody.innerHTML = '';
    
    // Add rows
    paginatedScans.forEach(scan => {
        const row = document.createElement('tr');
        
        const date = new Date(scan.created_at).toLocaleString();
        const riskClass = scan.risk_level.toLowerCase();
        
        row.innerHTML = `
            <td>${escapeHtml(scan.url)}</td>
            <td><span class="risk-cell ${riskClass}">${scan.risk_level}</span></td>
            <td>${Math.round(scan.risk_score)}</td>
            <td>${escapeHtml(scan.analyst_notes || '—')}</td>
            <td>${date}</td>
            <td>
                <button class="btn btn-secondary" data-action="view" data-scan-id="${escapeHtml(scan.scan_id)}">View</button>
                <button class="btn btn-secondary" data-action="edit" data-scan-id="${escapeHtml(scan.scan_id)}">Edit</button>
                <button class="btn btn-danger" data-action="delete" data-scan-id="${escapeHtml(scan.scan_id)}">Delete</button>
            </td>
        `;
        scansTableBody.appendChild(row);
    });
    
    // Update pagination
    updatePagination(totalPages);
}

// Update pagination controls
function updatePagination(totalPages) {
    if (totalPages <= 1) {
        paginationSection.style.display = 'none';
        return;
    }
    
    paginationSection.style.display = 'flex';
    pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
    
    prevBtn.disabled = currentPage === 1;
    nextBtn.disabled = currentPage === totalPages;
}

// Navigate to page
function goToPage(page) {
    const totalPages = Math.ceil(filteredScans.length / ITEMS_PER_PAGE);
    if (page >= 1 && page <= totalPages) {
        currentPage = page;
        displayScans();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

async function saveScan(event) {
    event.preventDefault();
    entryStatus.textContent = '';
    saveEntryBtn.disabled = true;

    const payload = {
        url: entryUrl.value.trim(),
        analyst_notes: entryNotes.value.trim()
    };
    const wasEditing = Boolean(editingScanId);

    try {
        const endpoint = editingScanId
            ? `${API_BASE}/scans/${encodeURIComponent(editingScanId)}`
            : `${API_BASE}/scans`;
        const response = await fetch(endpoint, {
            method: editingScanId ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Failed to save scan record');
        }

        resetEntryForm();
        entryStatus.textContent = wasEditing ? 'Record updated.' : 'Record added.';
        await loadScans();
    } catch (error) {
        console.error('Error saving scan record:', error);
        entryStatus.textContent = error.message || 'Failed to save scan record.';
    } finally {
        saveEntryBtn.disabled = false;
    }
}

function editScan(scanId) {
    const scan = allScans.find(item => item.scan_id === scanId);
    if (!scan) return;

    editingScanId = scanId;
    entryUrl.value = scan.url;
    entryNotes.value = scan.analyst_notes || '';
    entryHeading.textContent = 'Edit scan record';
    saveEntryBtn.textContent = 'Save Changes';
    cancelEditBtn.style.display = 'inline-flex';
    entryStatus.textContent = 'Changing the URL reruns the automated risk analysis.';
    scanEntryForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetEntryForm() {
    editingScanId = null;
    scanEntryForm.reset();
    entryHeading.textContent = 'Add a scan record';
    saveEntryBtn.textContent = 'Add Record';
    cancelEditBtn.style.display = 'none';
    entryStatus.textContent = '';
}

function handleScanAction(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;

    const scanId = button.dataset.scanId;
    if (button.dataset.action === 'view') viewScan(scanId);
    if (button.dataset.action === 'edit') editScan(scanId);
    if (button.dataset.action === 'delete') deleteScan(scanId);
}

// View scan details
async function viewScan(scanId) {
    try {
        const response = await fetch(`${API_BASE}/scans/${scanId}`);
        
        if (!response.ok) {
            alert('Failed to load scan details');
            return;
        }
        
        const scan = await response.json();
        
        // Display scan details (in a real app, you'd open a modal)
        alert(`URL: ${scan.url}\nRisk Level: ${scan.risk_level}\nScore: ${Math.round(scan.risk_score)}\nReasoning: ${scan.analyst_notes || 'Not provided'}`);
        
    } catch (error) {
        console.error('Error viewing scan:', error);
        alert('Failed to view scan');
    }
}

// Delete individual scan
async function deleteScan(scanId) {
    if (!confirm('Are you sure you want to delete this scan?')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/scans/${scanId}`, {
            method: 'DELETE'
        });
        
        if (!response.ok) {
            throw new Error('Failed to delete scan');
        }
        
        loadScans();
        
    } catch (error) {
        console.error('Error deleting scan:', error);
        alert('Failed to delete scan');
    }
}

// Delete all scans
async function deleteAllScans() {
    if (!confirm('Are you sure? This will delete ALL scans permanently.')) {
        return;
    }
    
    try {
        showLoading();
        
        const response = await fetch(`${API_BASE}/scans`, {
            method: 'DELETE'
        });
        
        if (!response.ok) {
            throw new Error('Failed to delete all scans');
        }
        
        loadScans();
        
    } catch (error) {
        console.error('Error deleting all scans:', error);
        alert('Failed to delete scans');
    }
}

// UI State functions
function showLoading() {
    loadingState.style.display = 'block';
    emptyState.style.display = 'none';
    scansTableBody.innerHTML = '';
}

function hideLoading() {
    loadingState.style.display = 'none';
}

function showEmptyState() {
    emptyState.style.display = 'block';
    loadingState.style.display = 'none';
    scansTableBody.innerHTML = '';
    paginationSection.style.display = 'none';
}

function hideEmpty() {
    emptyState.style.display = 'none';
}

// Utility functions
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
