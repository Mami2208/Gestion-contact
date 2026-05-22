var STORAGE_KEY = 'android_contacts_clone_v1';
var contacts = [];
var currentId = null;
var currentFilter = 'all';
var currentQuery = '';
var editMode = false;

var COLORS = ['#1e88e5', '#0f9d58', '#f4b400', '#db4437', '#8e24aa', '#00acc1', '#5e35b1', '#43a047'];

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getInitials(prenom, nom) {
    var first = (prenom || '').trim().charAt(0);
    var last = (nom || '').trim().charAt(0);
    var initials = (first + last).trim().toUpperCase();
    return initials || '?';
}

function splitDisplayName(displayName) {
    var parts = String(displayName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { prenom: '', nom: '' };
    if (parts.length === 1) return { prenom: parts[0], nom: '' };
    return { prenom: parts[0], nom: parts.slice(1).join(' ') };
}

function firstValue(list) {
    if (!Array.isArray(list) || !list.length) return '';
    var item = list[0];
    if (!item) return '';
    return String(item.value || item.number || item.formatted || item.streetAddress || item.name || '').trim();
}

function colorFromText(text) {
    var seed = String(text || 'contact').split('').reduce(function(sum, char) {
        return sum + char.charCodeAt(0);
    }, 0);
    return COLORS[seed % COLORS.length];
}

function normalizeContact(contact) {
    contact = contact || {};
    var prenom = String(contact.prenom || '').trim();
    var nom = String(contact.nom || '').trim();
    var telephone = String(contact.tel || '').trim();
    var email = String(contact.email || '').trim();
    var societe = String(contact.societe || '').trim();
    var label = [prenom, nom].filter(Boolean).join(' ').trim() || telephone || email || 'Contact';

    return {
        id: Number(contact.id) || Date.now() + Math.floor(Math.random() * 100000),
        prenom: prenom,
        nom: nom,
        societe: societe,
        tel: telephone,
        email: email,
        adresse: String(contact.adresse || '').trim(),
        naissance: String(contact.naissance || '').trim(),
        note: String(contact.note || '').trim(),
        favorite: Boolean(contact.favorite || contact.fav),
        color: contact.color || colorFromText(label),
        source: contact.source || 'local',
        createdAt: Number(contact.createdAt) || Date.now(),
        updatedAt: Date.now()
    };
}

function loadContacts() {
    try {
        var raw = localStorage.getItem(STORAGE_KEY);
        var parsed = raw ? JSON.parse(raw) : [];
        contacts = Array.isArray(parsed) ? parsed.map(normalizeContact) : [];
    } catch (error) {
        contacts = [];
    }
}

function saveContacts() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(contacts));
    } catch (error) {}
}

function contactLabel(contact) {
    return [contact.prenom, contact.nom].filter(Boolean).join(' ').trim() || contact.tel || contact.email || 'Contact';
}

function contactKey(contact) {
    return [contact.prenom || '', contact.nom || '', contact.tel || '', contact.email || '', contact.societe || '']
        .join('|')
        .toLowerCase()
        .trim();
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(function(screen) {
        screen.classList.remove('screen-active');
    });
    document.getElementById(screenId).classList.add('screen-active');
    window.scrollTo(0, 0);
}

function filteredContacts() {
    var query = currentQuery.toLowerCase().trim();
    var list = contacts.filter(function(contact) {
        var label = contactLabel(contact).toLowerCase();
        var haystack = [label, contact.tel, contact.email, contact.societe, contact.note].join(' ').toLowerCase();
        var matchesQuery = !query || haystack.indexOf(query) !== -1;
        var matchesFilter = currentFilter === 'all' || (currentFilter === 'favorites' && contact.favorite);
        return matchesQuery && matchesFilter;
    });

    return list.sort(function(a, b) {
        return contactLabel(a).localeCompare(contactLabel(b), 'fr', { sensitivity: 'base' });
    });
}

function groupContacts(list) {
    var groups = {};
    list.forEach(function(contact) {
        var letter = contactLabel(contact).charAt(0).toUpperCase();
        if (!/[A-ZÀ-ÿ]/.test(letter)) letter = '#';
        if (!groups[letter]) groups[letter] = [];
        groups[letter].push(contact);
    });
    return Object.keys(groups).sort(function(a, b) {
        if (a === '#') return 1;
        if (b === '#') return -1;
        return a.localeCompare(b, 'fr');
    }).map(function(letter) {
        return { letter: letter, items: groups[letter] };
    });
}

function updateSummary() {
    var total = contacts.length;
    var favorites = contacts.filter(function(contact) { return contact.favorite; }).length;
    document.getElementById('contactsSummary').textContent = total + ' contact' + (total > 1 ? 's' : '');
    document.getElementById('detailMeta').textContent = favorites + ' favori' + (favorites > 1 ? 's' : '');
}

function renderList() {
    var list = filteredContacts();
    var container = document.getElementById('contactList');
    var emptyState = document.getElementById('emptyState');

    updateSummary();

    if (!list.length) {
        container.innerHTML = '';
        emptyState.style.display = 'flex';
        return;
    }

    emptyState.style.display = 'none';
    container.innerHTML = groupContacts(list).map(function(group) {
        return '<section class="alpha-group">' +
            '<div class="alpha-header">' + escapeHtml(group.letter) + '</div>' +
            group.items.map(function(contact) {
                return '<button class="contact-row" type="button" data-id="' + contact.id + '">' +
                    '<div class="contact-avatar" style="background:' + escapeHtml(contact.color) + '">' +
                        escapeHtml(getInitials(contact.prenom, contact.nom)) +
                    '</div>' +
                    '<div class="contact-main">' +
                        '<div class="contact-name">' + escapeHtml(contactLabel(contact)) + (contact.favorite ? '<span class="favorite-dot">★</span>' : '') + '</div>' +
                        '<div class="contact-subtitle">' + escapeHtml(contact.societe || contact.tel || contact.email || 'Aucun détail') + '</div>' +
                    '</div>' +
                    '<span class="material-symbols-outlined row-chevron">chevron_right</span>' +
                '</button>';
            }).join('') +
        '</section>';
    }).join('');
}

function renderDetail(contact) {
    document.getElementById('detailAvatar').textContent = getInitials(contact.prenom, contact.nom);
    document.getElementById('detailAvatar').style.background = contact.color;
    document.getElementById('detailName').textContent = contactLabel(contact);
    document.getElementById('detailMeta').textContent = contact.societe || contact.tel || contact.email || 'Contacts';
    document.getElementById('favIcon').textContent = contact.favorite ? 'star' : 'star_border';

    var fields = [
        { label: 'Téléphone', value: contact.tel, icon: 'call' },
        { label: 'Email', value: contact.email, icon: 'email' },
        { label: 'Adresse', value: contact.adresse, icon: 'location_on' },
        { label: 'Naissance', value: contact.naissance, icon: 'cake' },
        { label: 'Note', value: contact.note, icon: 'notes' }
    ].filter(function(field) { return field.value; });

    var detailFields = document.getElementById('detailFields');
    detailFields.innerHTML = fields.map(function(field) {
        return '<div class="detail-row">' +
            '<div class="detail-row-icon"><span class="material-symbols-outlined">' + field.icon + '</span></div>' +
            '<div class="detail-row-body">' +
                '<div class="detail-row-label">' + escapeHtml(field.label) + '</div>' +
                '<div class="detail-row-value">' + escapeHtml(field.value) + '</div>' +
            '</div>' +
        '</div>';
    }).join('') || '<div class="detail-empty">Aucune information supplémentaire</div>';
}

function openDetail(id) {
    var contact = contacts.find(function(item) { return item.id === id; });
    if (!contact) return;
    currentId = contact.id;
    renderDetail(contact);
    showScreen('detailScreen');
}

function resetForm() {
    ['fPrenom', 'fNom', 'fSociete', 'fTel', 'fEmail', 'fAdresse', 'fNaissance', 'fNote'].forEach(function(id) {
        var element = document.getElementById(id);
        if (element) element.value = '';
    });
    document.getElementById('formAvatar').textContent = '?';
    document.getElementById('deleteSection').style.display = 'none';
}

function updateFormAvatar() {
    var prenom = document.getElementById('fPrenom').value;
    var nom = document.getElementById('fNom').value;
    document.getElementById('formAvatar').textContent = getInitials(prenom, nom);
    document.getElementById('formAvatar').style.background = colorFromText([prenom, nom].join(' '));
}

function openForm(isEdit) {
    editMode = Boolean(isEdit);
    document.getElementById('formTitle').textContent = editMode ? 'Modifier le contact' : 'Nouveau contact';
    document.getElementById('deleteSection').style.display = editMode ? 'block' : 'none';

    if (editMode) {
        var contact = contacts.find(function(item) { return item.id === currentId; });
        if (!contact) return;
        document.getElementById('fPrenom').value = contact.prenom || '';
        document.getElementById('fNom').value = contact.nom || '';
        document.getElementById('fSociete').value = contact.societe || '';
        document.getElementById('fTel').value = contact.tel || '';
        document.getElementById('fEmail').value = contact.email || '';
        document.getElementById('fAdresse').value = contact.adresse || '';
        document.getElementById('fNaissance').value = contact.naissance || '';
        document.getElementById('fNote').value = contact.note || '';
        document.getElementById('formAvatar').style.background = contact.color;
    } else {
        resetForm();
        document.getElementById('formAvatar').style.background = colorFromText(Date.now());
    }

    updateFormAvatar();
    showScreen('formScreen');
}

function saveContact() {
    var prenom = document.getElementById('fPrenom').value.trim();
    var nom = document.getElementById('fNom').value.trim();
    var tel = document.getElementById('fTel').value.trim();
    var email = document.getElementById('fEmail').value.trim();

    if (!prenom && !nom && !tel && !email) {
        alert('Ajoute au moins un nom, un téléphone ou un email.');
        return;
    }

    var payload = normalizeContact({
        prenom: prenom,
        nom: nom,
        societe: document.getElementById('fSociete').value.trim(),
        tel: tel,
        email: email,
        adresse: document.getElementById('fAdresse').value.trim(),
        naissance: document.getElementById('fNaissance').value,
        note: document.getElementById('fNote').value.trim(),
        color: colorFromText([prenom, nom, tel, email].join(' '))
    });

    if (editMode) {
        var index = contacts.findIndex(function(item) { return item.id === currentId; });
        if (index !== -1) {
            payload.id = contacts[index].id;
            payload.favorite = contacts[index].favorite;
            payload.createdAt = contacts[index].createdAt;
            payload.color = contacts[index].color;
            // preserve existing nativeId when editing
            if (contacts[index].nativeId) payload.nativeId = contacts[index].nativeId;
            contacts[index] = Object.assign({}, contacts[index], payload, { updatedAt: Date.now() });
        }
    } else {
        contacts.push(payload);
        currentId = payload.id;
    }

    saveContacts();
    renderList();
    renderDetail(contacts.find(function(item) { return item.id === currentId; }));
    showScreen('detailScreen');

    // Attempt to sync the saved contact to device contacts (create or update)
    try {
        if (window.navigator && navigator.contacts) {
            var toSync = contacts.find(function(item) { return item.id === currentId; });
            if (toSync) {
                syncContactToDevice(toSync, function(err, saved) {
                    if (err) console.warn('syncContactToDevice error:', err);
                    else console.log('Contact synced to device', saved && (saved.id || saved.rawId));
                });
            }
        }
    } catch (e) { console.warn('sync attempt failed', e); }
}

function deleteContact(id) {
    var contact = contacts.find(function(item) { return item.id === id; });
    if (!contact) return;
    if (!confirm('Supprimer ' + contactLabel(contact) + ' ?')) return;
    // If contact is linked to native contact, attempt device deletion first
    if (window.navigator && navigator.contacts && (contact.nativeId || contact.source === 'device')) {
        deleteFromDevice(contact, function(err) {
            if (err) console.warn('deleteFromDevice failed:', err);
            // Remove locally regardless of device result
            contacts = contacts.filter(function(item) { return item.id !== id; });
            saveContacts();
            currentId = null;
            renderList();
            showScreen('listScreen');
        });
    } else {
        contacts = contacts.filter(function(item) { return item.id !== id; });
        saveContacts();
        currentId = null;
        renderList();
        showScreen('listScreen');
    }
}

// --- Native contacts helpers -------------------------------------------------
function requestContactsPermission(cb) {
    cb = cb || function(){};
    try {
        if (window.cordova && window.cordova.plugins && window.cordova.plugins.permissions) {
            var perms = cordova.plugins.permissions;
            var list = [perms.WRITE_CONTACTS, perms.READ_CONTACTS];
            perms.requestPermissions(list, function(status) {
                var granted = false;
                if (Array.isArray(status)) granted = status.every(function(s){ return s.hasPermission; });
                else granted = !!status.hasPermission;
                cb(granted);
            }, function() { cb(false); });
        } else {
            cb(true);
        }
    } catch (e) { cb(false); }
}

function syncContactToDevice(appContact, cb) {
    cb = cb || function(){};
    if (!appContact) return cb(new Error('no-contact'));
    if (!navigator.contacts) return cb(new Error('cordova-contacts-missing'));

    requestContactsPermission(function(granted) {
        if (!granted) return cb(new Error('permission-denied'));

        var options = new ContactFindOptions();
        options.filter = appContact.nativeId || appContact.tel || appContact.email || contactLabel(appContact);
        options.multiple = true;

        navigator.contacts.find(['id','rawId','displayName','name','phoneNumbers','emails','addresses','organizations','note'], function(results) {
            var found = null;
            for (var i = 0; i < results.length; i++) {
                var r = results[i];
                if (appContact.nativeId && (r.id === appContact.nativeId || r.rawId === appContact.nativeId)) { found = r; break; }
                if (appContact.tel && r.phoneNumbers && r.phoneNumbers.some(function(p){ var v=(p.value||p.number||''); return v && v.indexOf(appContact.tel) !== -1; })) { found = r; break; }
                if (appContact.email && r.emails && r.emails.some(function(e){ return (e.value||'').toLowerCase() === appContact.email.toLowerCase(); })) { found = r; break; }
            }

            if (found) {
                try {
                    found.displayName = contactLabel(appContact);
                    found.name = { givenName: appContact.prenom, familyName: appContact.nom };
                    found.phoneNumbers = appContact.tel ? [new ContactField('mobile', appContact.tel, true)] : [];
                    found.emails = appContact.email ? [new ContactField('work', appContact.email, false)] : [];
                    found.organizations = appContact.societe ? [{ name: appContact.societe }] : [];
                    found.addresses = appContact.adresse ? [{ formatted: appContact.adresse }] : [];
                    found.note = appContact.note || '';
                    found.save(function(saved) {
                        appContact.nativeId = saved.id || saved.rawId || appContact.nativeId;
                        appContact.source = 'device';
                        saveContacts();
                        cb(null, saved);
                    }, function(err) { cb(err); });
                } catch (e) { cb(e); }
            } else {
                try {
                    var nc = navigator.contacts.create();
                    nc.displayName = contactLabel(appContact);
                    nc.name = { givenName: appContact.prenom, familyName: appContact.nom };
                    nc.phoneNumbers = appContact.tel ? [new ContactField('mobile', appContact.tel, true)] : [];
                    nc.emails = appContact.email ? [new ContactField('work', appContact.email, false)] : [];
                    nc.organizations = appContact.societe ? [{ name: appContact.societe }] : [];
                    nc.addresses = appContact.adresse ? [{ formatted: appContact.adresse }] : [];
                    nc.note = appContact.note || '';
                    nc.save(function(saved) {
                        appContact.nativeId = saved.id || saved.rawId || '';
                        appContact.source = 'device';
                        saveContacts();
                        cb(null, saved);
                    }, function(err) { cb(err); });
                } catch (e) { cb(e); }
            }
        }, function(err) { cb(err); }, options);
    });
}

function deleteFromDevice(appContact, cb) {
    cb = cb || function(){};
    if (!appContact) return cb(new Error('no-contact'));
    if (!navigator.contacts) return cb(new Error('cordova-contacts-missing'));

    requestContactsPermission(function(granted) {
        if (!granted) return cb(new Error('permission-denied'));

        var options = new ContactFindOptions();
        options.filter = appContact.nativeId || appContact.tel || appContact.email || contactLabel(appContact);
        options.multiple = true;

        navigator.contacts.find(['id','rawId','displayName','phoneNumbers','emails'], function(results) {
            var toRemove = null;
            for (var i = 0; i < results.length; i++) {
                var r = results[i];
                if (appContact.nativeId && (r.id === appContact.nativeId || r.rawId === appContact.nativeId)) { toRemove = r; break; }
                if (appContact.tel && r.phoneNumbers && r.phoneNumbers.some(function(p){ var v=(p.value||p.number||''); return v && v.indexOf(appContact.tel) !== -1; })) { toRemove = r; break; }
                if (appContact.email && r.emails && r.emails.some(function(e){ return (e.value||'').toLowerCase() === appContact.email.toLowerCase(); })) { toRemove = r; break; }
            }

            if (!toRemove) return cb(new Error('not-found'));
            try {
                toRemove.remove(function() {
                    cb(null);
                }, function(err) { cb(err); });
            } catch (e) { cb(e); }
        }, function(err) { cb(err); }, options);
    });
}

function firstContactField(list) {
    return firstValue(list);
}

function nativeContactToApp(nativeContact) {
    var name = nativeContact.name || {};
    var displayName = nativeContact.displayName || [name.givenName, name.familyName].filter(Boolean).join(' ');
    var fallback = splitDisplayName(displayName);
    var tel = firstContactField(nativeContact.phoneNumbers);
    var email = firstContactField(nativeContact.emails);
    var adresse = firstContactField(nativeContact.addresses);
    var societe = firstContactField(nativeContact.organizations);

    return normalizeContact({
        prenom: name.givenName || fallback.prenom,
        nom: name.familyName || fallback.nom,
        societe: societe,
        tel: tel,
        email: email,
        adresse: adresse,
        naissance: nativeContact.birthday || '',
        note: nativeContact.note || '',
        source: 'device',
        color: colorFromText(displayName || tel || email)
    });
}

function importNativeContacts() {
    if (!navigator.contacts || typeof navigator.contacts.find !== 'function') {
        alert('Le plugin Cordova Contacts n\'est pas disponible ici.');
        return;
    }

    if (!confirm('Importer les contacts du téléphone dans l\'application ?')) return;

    navigator.contacts.find(
        ['displayName', 'name', 'phoneNumbers', 'emails', 'addresses', 'organizations', 'birthday', 'note'],
        function(results) {
            var imported = 0;
            var updated = 0;

            (results || []).forEach(function(nativeContact) {
                var contact = nativeContactToApp(nativeContact);
                if (!contact.prenom && !contact.nom && !contact.tel && !contact.email) return;

                var key = contactKey(contact);
                var existingIndex = contacts.findIndex(function(item) {
                    return contactKey(item) === key;
                });

                if (existingIndex !== -1) {
                    contacts[existingIndex] = Object.assign({}, contacts[existingIndex], contact, {
                        favorite: contacts[existingIndex].favorite,
                        color: contacts[existingIndex].color,
                        updatedAt: Date.now()
                    });
                    updated += 1;
                } else {
                    contacts.push(contact);
                    imported += 1;
                }
            });

            saveContacts();
            renderList();
            alert('Import terminé : ' + imported + ' ajoutés, ' + updated + ' mis à jour.');
        },
        function(error) {
            alert('Impossible de lire les contacts natifs : ' + (error && error.code ? error.code : 'erreur inconnue'));
        },
        { multiple: true }
    );
}

function bindEvents() {
    document.getElementById('searchInput').addEventListener('input', function(event) {
        currentQuery = event.target.value || '';
        renderList();
    });

    document.getElementById('clearSearch').addEventListener('click', function() {
        document.getElementById('searchInput').value = '';
        currentQuery = '';
        renderList();
    });

    document.getElementById('filterChips').addEventListener('click', function(event) {
        var button = event.target.closest('.chip');
        if (!button) return;
        document.querySelectorAll('.chip').forEach(function(chip) {
            chip.classList.remove('chip-active');
        });
        button.classList.add('chip-active');
        currentFilter = button.dataset.filter;
        renderList();
    });

    document.getElementById('contactList').addEventListener('click', function(event) {
        var row = event.target.closest('.contact-row');
        if (!row) return;
        openDetail(Number(row.dataset.id));
    });

    document.getElementById('btnAdd').addEventListener('click', function() {
        currentId = null;
        openForm(false);
    });

    document.getElementById('fabAdd').addEventListener('click', function() {
        currentId = null;
        openForm(false);
    });

    document.getElementById('btnImportNative').addEventListener('click', importNativeContacts);

    document.getElementById('btnBackDetail').addEventListener('click', function() {
        showScreen('listScreen');
    });

    document.getElementById('btnCancelForm').addEventListener('click', function() {
        if (currentId && editMode) {
            showScreen('detailScreen');
        } else {
            showScreen('listScreen');
        }
    });

    document.getElementById('btnEdit').addEventListener('click', function() {
        openForm(true);
    });

    document.getElementById('btnDelete').addEventListener('click', function() {
        deleteContact(currentId);
    });

    document.getElementById('btnDeleteForm').addEventListener('click', function() {
        deleteContact(currentId);
    });

    document.getElementById('btnToggleFav').addEventListener('click', function() {
        var index = contacts.findIndex(function(item) { return item.id === currentId; });
        if (index === -1) return;
        contacts[index].favorite = !contacts[index].favorite;
        contacts[index].updatedAt = Date.now();
        saveContacts();
        renderList();
        renderDetail(contacts[index]);
    });

    document.getElementById('btnCall').addEventListener('click', function() {
        var contact = contacts.find(function(item) { return item.id === currentId; });
        if (contact && contact.tel) window.location.href = 'tel:' + contact.tel;
        else alert('Aucun numéro de téléphone');
    });

    document.getElementById('btnSms').addEventListener('click', function() {
        var contact = contacts.find(function(item) { return item.id === currentId; });
        if (contact && contact.tel) window.location.href = 'sms:' + contact.tel;
        else alert('Aucun numéro de téléphone');
    });

    document.getElementById('btnEmail').addEventListener('click', function() {
        var contact = contacts.find(function(item) { return item.id === currentId; });
        if (contact && contact.email) window.location.href = 'mailto:' + contact.email;
        else alert('Aucune adresse email');
    });

    document.getElementById('btnSave').addEventListener('click', saveContact);
    document.getElementById('contactForm').addEventListener('submit', function(event) {
        event.preventDefault();
        saveContact();
    });

    ['fPrenom', 'fNom'].forEach(function(id) {
        document.getElementById(id).addEventListener('input', updateFormAvatar);
    });
}

document.addEventListener('deviceready', function() {
    loadContacts();
    bindEvents();
    renderList();
    showScreen('listScreen');
}, false);

document.addEventListener('DOMContentLoaded', function() {
    loadContacts();
    bindEvents();
    renderList();
    showScreen('listScreen');
});