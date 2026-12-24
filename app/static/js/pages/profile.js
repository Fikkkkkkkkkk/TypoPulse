document.addEventListener("DOMContentLoaded", () => {

    // Generic AJAX form submit helper
    async function submitFormAjax(form, submitBtn, successCallback) {
        const url = form.getAttribute('action') || window.location.href;
        const formData = new FormData(form);
        
        const originalBtnContent = submitBtn ? submitBtn.innerHTML : null;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.style.opacity = '0.7';
            submitBtn.innerHTML = `<i class="fa-solid fa-circle-notch animate-spin mr-2"></i>Processing...`;
        }
        
        try {
            const response = await fetch(url, {
                method: 'POST',
                body: formData,
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRFToken': window.csrfToken
                }
            });
            
            const data = await response.json();
            
            if (response.ok && data.status === 'success') {
                showToast(data.message, 'success');
                if (successCallback) successCallback(data);
            } else {
                showToast(data.message || 'An error occurred.', 'error');
            }
        } catch (error) {
            showToast('Network error. Please check your connection.', 'error');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.style.opacity = '1';
                submitBtn.innerHTML = originalBtnContent;
            }
        }
    }

    // Dynamic sidebar highlights on scrolling sections
    const sidebarLinks = document.querySelectorAll('.sidebar-link');
    const sections = document.querySelectorAll('#account-section, #password-section, #danger-section');

    window.addEventListener('scroll', () => {
        let currentSec = "";
        sections.forEach(sec => {
            const rect = sec.getBoundingClientRect();
            const absoluteTop = rect.top + window.pageYOffset;
            if (window.pageYOffset >= absoluteTop - 150) {
                currentSec = sec.getAttribute('id');
            }
        });

        // Force select last section if scrolled to absolute bottom
        if (window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 50) {
            currentSec = sections[sections.length - 1].getAttribute('id');
        }

        sidebarLinks.forEach(link => {
            link.classList.remove('text-brand-accent', 'bg-brand-accent/10');
            link.classList.add('text-brand-textMuted');
            
            if (link.getAttribute('href') === `#${currentSec}`) {
                link.classList.remove('text-brand-textMuted');
                link.classList.add('text-brand-accent', 'bg-brand-accent/10');
            }
        });
    });

    // Smooth scroll sections into viewport center upon clicking sidebar link
    sidebarLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            const targetId = link.getAttribute('href');
            if (targetId.startsWith('#')) {
                const targetSection = document.querySelector(targetId);
                if (targetSection) {
                    e.preventDefault();
                    targetSection.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center'
                    });
                    history.pushState(null, null, targetId);
                }
            }
        });
    });

    // Form 1: Username AJAX submission
    const usernameForm = document.getElementById('username-form');
    if (usernameForm) {
        usernameForm.addEventListener('submit', (e) => {
            e.preventDefault();
            submitFormAjax(usernameForm, usernameForm.querySelector('button[type="submit"]'), (data) => {
                // Update header navbar username
                const navSpan = document.querySelector('[title="Account Settings"] span');
                if (navSpan) navSpan.textContent = data.username;
                
                // Update left avatar card username
                const cardSpan = document.querySelector('.flex-shrink-0 span.font-semibold');
                if (cardSpan) cardSpan.textContent = data.username;
                
                // Update fallback initials text
                const placeholder = document.getElementById('avatar-placeholder');
                if (placeholder) placeholder.textContent = data.username[0].toUpperCase();
                
                // Update navbar fallback initials text
                const navPlaceholder = document.getElementById('nav-avatar-placeholder');
                if (navPlaceholder) navPlaceholder.textContent = data.username[0].toUpperCase();
            });
        });
    }

    // Form 2: Email AJAX submission
    const emailForm = document.getElementById('email-form');
    if (emailForm) {
        emailForm.addEventListener('submit', (e) => {
            e.preventDefault();
            submitFormAjax(emailForm, emailForm.querySelector('button[type="submit"]'));
        });
    }

    // Form 3: Password AJAX submission
    const passwordForm = document.getElementById('password-form');
    if (passwordForm) {
        passwordForm.addEventListener('submit', (e) => {
            e.preventDefault();
            submitFormAjax(passwordForm, passwordForm.querySelector('button[type="submit"]'), () => {
                passwordForm.reset();
            });
        });
    }

    // Danger zone
    async function postDanger(form) {
        try {
            const response = await fetch(form.action, {
                method: 'POST',
                headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRFToken': window.csrfToken }
            });
            const data = await response.json();
            const isDone = data.status === 'success';
            showToast(data.message || 'An error occurred.', isDone ? 'success' : 'error');
            return isDone;
        } catch (err) {
            showToast('Network error.', 'error');
            return false;
        }
    }

    const clearHistoryForm = document.getElementById('clear-history-form');
    setUpConfirmButton(clearHistoryForm, () => postDanger(clearHistoryForm));

    const deleteAccountForm = document.getElementById('delete-account-form');
    setUpConfirmButton(deleteAccountForm, async () => {
        if (!await postDanger(deleteAccountForm)) return;
        await new Promise(resolve => setTimeout(resolve, 1500)); // Time to read the message
        window.location.href = window.profileConfig.indexUrl;
    });

    // Avatar trigger, instant local preview and AJAX save
    const avatarClickZone = document.getElementById('avatar-click-zone');
    const avatarInput = document.getElementById('avatar-input');
    const avatarForm = document.getElementById('avatar-form');
    const avatarSaveBtn = document.getElementById('avatar-save-btn');
    const avatarCancelBtn = document.getElementById('avatar-cancel-btn');
    const avatarRemoveForm = document.getElementById('avatar-remove-form');
    const avatarPreviewImg = document.getElementById('avatar-preview-img');
    const avatarPlaceholder = document.getElementById('avatar-placeholder');
    
    let originalAvatarSrc = avatarPreviewImg ? avatarPreviewImg.src : null;
    let originalHasAvatar = window.profileConfig.originalHasAvatar;
    
    if (avatarClickZone && avatarInput) {
        avatarClickZone.addEventListener('click', () => {
            avatarInput.click();
        });
        
        avatarInput.addEventListener('change', () => {
            if (avatarInput.files.length > 0) {
                const file = avatarInput.files[0];
                if (file.size > 2 * 1024 * 1024) {
                    showToast('Pictures can be up to 2 MB.', 'error');
                    avatarInput.value = "";
                    return;
                }
                const fileUrl = URL.createObjectURL(file);
                
                // Show preview
                if (avatarPreviewImg) {
                    avatarPreviewImg.src = fileUrl;
                    avatarPreviewImg.classList.remove('hidden');
                }
                if (avatarPlaceholder) {
                    avatarPlaceholder.classList.add('hidden');
                }
                
                // Show Save and Cancel buttons
                avatarSaveBtn.classList.remove('hidden');
                avatarCancelBtn.classList.remove('hidden');
                
                // Hide Remove button
                if (avatarRemoveForm) {
                    avatarRemoveForm.classList.add('hidden');
                }
            }
        });
        
        avatarCancelBtn.addEventListener('click', () => {
            avatarInput.value = "";
            
            if (originalHasAvatar) {
                if (avatarPreviewImg) {
                    avatarPreviewImg.src = originalAvatarSrc;
                    avatarPreviewImg.classList.remove('hidden');
                }
            } else {
                if (avatarPreviewImg) {
                    avatarPreviewImg.classList.add('hidden');
                }
                if (avatarPlaceholder) {
                    avatarPlaceholder.classList.remove('hidden');
                }
            }
            
            avatarSaveBtn.classList.add('hidden');
            avatarCancelBtn.classList.add('hidden');
            
            if (originalHasAvatar && avatarRemoveForm) {
                avatarRemoveForm.classList.remove('hidden');
            }
        });
        
        // Avatar Form AJAX Submit handler
        avatarForm.addEventListener('submit', (e) => {
            e.preventDefault();
            submitFormAjax(avatarForm, avatarSaveBtn, (data) => {
                originalHasAvatar = true;
                originalAvatarSrc = data.url;
                
                avatarSaveBtn.classList.add('hidden');
                avatarCancelBtn.classList.add('hidden');
                
                if (avatarPreviewImg) {
                    avatarPreviewImg.src = data.url;
                    avatarPreviewImg.classList.remove('hidden');
                }
                
                if (avatarRemoveForm) {
                    avatarRemoveForm.classList.remove('hidden');
                }
                
                // Update global navbar profile image dynamically
                const navAvatarLink = document.querySelector('[title="Account Settings"]');
                if (navAvatarLink) {
                    let navImg = navAvatarLink.querySelector('img');
                    let navPlaceholder = document.getElementById('nav-avatar-placeholder');
                    if (!navImg) {
                        navImg = document.createElement('img');
                        navImg.className = 'w-7 h-7 rounded-full object-cover';
                        navAvatarLink.insertBefore(navImg, navAvatarLink.firstChild);
                    }
                    navImg.src = data.url;
                    navImg.classList.remove('hidden');
                    if (navPlaceholder) navPlaceholder.remove();
                }
            });
        });
    }

    // Avatar Remove AJAX Submit handler
    if (avatarRemoveForm) {
        avatarRemoveForm.addEventListener('submit', (e) => {
            e.preventDefault();
            submitFormAjax(avatarRemoveForm, avatarRemoveForm.querySelector('button[type="submit"]'), () => {
                originalHasAvatar = false;
                originalAvatarSrc = null;
                avatarInput.value = "";
                
                if (avatarPreviewImg) {
                    avatarPreviewImg.classList.add('hidden');
                    avatarPreviewImg.src = "";
                }
                if (avatarPlaceholder) {
                    avatarPlaceholder.classList.remove('hidden');
                }
                
                avatarRemoveForm.classList.add('hidden');
                avatarSaveBtn.classList.add('hidden');
                avatarCancelBtn.classList.add('hidden');
                
                // Reset global navbar profile image dynamically to fallback letter initials
                const navAvatarLink = document.querySelector('[title="Account Settings"]');
                if (navAvatarLink) {
                    const navImg = navAvatarLink.querySelector('img');
                    if (navImg) navImg.remove();
                    
                    let navPlaceholder = document.getElementById('nav-avatar-placeholder');
                    if (!navPlaceholder) {
                        navPlaceholder = document.createElement('div');
                        navPlaceholder.id = 'nav-avatar-placeholder';
                        navPlaceholder.className = 'w-7 h-7 rounded-full bg-brand-accent flex items-center justify-center text-xs font-bold text-brand-bg uppercase flex-shrink-0 select-none';
                        navAvatarLink.insertBefore(navPlaceholder, navAvatarLink.firstChild);
                    }
                    const currentUsername = document.querySelector('.flex-shrink-0 span.font-semibold')?.textContent || 'U';
                    navPlaceholder.textContent = currentUsername[0].toUpperCase();
                }
            });
        });
    }
    
    // Listen Esc key to return to test
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            window.location.href = window.profileConfig.indexUrl;
        }
    });
});
