/**
 * secure_store.js
 * Handles local data persistence, encryption, and decryption.
 */

// Prefix for localStorage key to avoid collision
const CONST_STORAGE_KEY = 'secure_link_manager_data';

class SecureStore {
    constructor() {
        this.masterKey = null; // Stored in memory only, while app is running
        this.data = {
            folders: [
                { id: 'default', name: '기본 폴더', createdAt: Date.now() }
            ],
            links: []
        };
    }

    /**
     * Set the master password to unlock or initialize the store
     */
    async unlock(password) {
        if (!password) return false;

        const encryptedData = localStorage.getItem(CONST_STORAGE_KEY);

        if (encryptedData) {
            // Attempt to decrypt existing data
            try {
                const bytes = CryptoJS.AES.decrypt(encryptedData, password);
                const decryptedStr = bytes.toString(CryptoJS.enc.Utf8);

                if (!decryptedStr) throw new Error("Invalid password");

                // Success: Load data and set key
                this.data = JSON.parse(decryptedStr);
                this.masterKey = password;
                return true;
            } catch (e) {
                console.error("Decryption failed:", e);
                return false;
            }
        } else {
            // No data exists, initialize new store with this password
            this.masterKey = password;
            this.save();
            return true;
        }
    }

    /**
     * Check if a database already exists
     */
    hasData() {
        return localStorage.getItem(CONST_STORAGE_KEY) !== null;
    }

    /**
     * Lock the store by clearing the master key from memory
     */
    lock() {
        this.masterKey = null;
        this.data = { folders: [], links: [] };
    }

    /**
     * Save current data to localStorage (encrypted)
     */
    save() {
        if (!this.masterKey) throw new Error("Cannot save: Store is locked.");

        const dataStr = JSON.stringify(this.data);
        const encryptedData = CryptoJS.AES.encrypt(dataStr, this.masterKey).toString();

        localStorage.setItem(CONST_STORAGE_KEY, encryptedData);
    }

    /**
     * Change master password
     */
    changePassword(newPassword) {
        if (!this.masterKey) throw new Error("Cannot change password: Store is locked.");
        if (!newPassword || newPassword.length < 4) return false;

        this.masterKey = newPassword;
        this.save();
        return true;
    }

    /**
     * Export raw encrypted backup file
     */
    exportData() {
        const encryptedData = localStorage.getItem(CONST_STORAGE_KEY);
        if (!encryptedData) return null;

        return encryptedData;
    }

    /**
     * Replace storage with imported data file
     */
    async importData(encryptedData) {
        if (!this.masterKey) return false;

        try {
            // Test if the current password can decrypt this imported data
            const bytes = CryptoJS.AES.decrypt(encryptedData, this.masterKey);
            const decryptedStr = bytes.toString(CryptoJS.enc.Utf8);

            if (!decryptedStr) return false;

            // Valid! Parse, re-save to localstorage and memory
            this.data = JSON.parse(decryptedStr);
            localStorage.setItem(CONST_STORAGE_KEY, encryptedData);
            return true;
        } catch (e) {
            console.error("Import failed - invalid data or password mismatch");
            return false;
        }
    }

    // --- Data Management API ---

    getFolders() {
        return this.data.folders || [];
    }

    addFolder(name) {
        const folder = {
            id: 'folder_' + Date.now() + Math.random().toString(36).substring(2, 9),
            name: name,
            createdAt: Date.now()
        };
        this.data.folders.push(folder);
        this.save();
        return folder;
    }

    editFolder(id, newName) {
        const folder = this.data.folders.find(f => f.id === id);
        if (folder) {
            folder.name = newName;
            this.save();
            return true;
        }
        return false;
    }

    deleteFolder(id) {
        if (id === 'default') return false; // Cannot delete default folder

        this.data.folders = this.data.folders.filter(f => f.id !== id);
        // Move links to default folder
        this.data.links.forEach(l => {
            if (l.folderId === id) l.folderId = 'default';
        });
        this.save();
        return true;
    }

    getLinks(folderId = null) {
        if (!folderId || folderId === 'all') {
            return this.data.links || [];
        }
        return (this.data.links || []).filter(l => l.folderId === folderId);
    }

    addLink(url, title, desc, folderId, thumbnail = null) {
        const link = {
            id: 'link_' + Date.now() + Math.random().toString(36).substring(2, 9),
            url,
            title: title || url,
            desc: desc || '',
            folderId: folderId || 'default',
            thumbnail: thumbnail, // Optional image url
            createdAt: Date.now()
        };
        this.data.links.push(link);
        this.save();
        return link;
    }

    editLink(id, url, title, desc, folderId, thumbnail = null) {
        const link = this.data.links.find(l => l.id === id);
        if (link) {
            link.url = url;
            link.title = title;
            link.desc = desc;
            link.folderId = folderId;
            if (thumbnail !== undefined) link.thumbnail = thumbnail;
            this.save();
            return true;
        }
        return false;
    }

    deleteLink(id) {
        this.data.links = this.data.links.filter(l => l.id !== id);
        this.save();
        return true;
    }
}

// Expose globally
window.store = new SecureStore();
