// Short messages in the corner of the screen
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');

    const toast = document.createElement('div');
    toast.className = `flex items-center gap-3 px-4 py-3 rounded-2xl border backdrop-blur-xl shadow-2xl transition-all duration-300 translate-x-12 opacity-0 pointer-events-auto max-w-sm text-xs font-semibold`;

    if (type === 'success') {
        toast.className += ' bg-emerald-500/10 border-emerald-500/30 text-emerald-400';
        toast.innerHTML = `<i class="fa-solid fa-circle-check text-sm flex-shrink-0"></i><span></span>`;
    } else if (type === 'error') {
        toast.className += ' bg-red-500/10 border-red-500/30 text-red-400';
        toast.innerHTML = `<i class="fa-solid fa-circle-exclamation text-sm flex-shrink-0"></i><span></span>`;
    } else {
        toast.className += ' bg-blue-500/10 border-blue-500/30 text-blue-400';
        toast.innerHTML = `<i class="fa-solid fa-circle-info text-sm flex-shrink-0"></i><span></span>`;
    }

    toast.querySelector('span').textContent = message;
    container.appendChild(toast);

    // Trigger entry transition
    setTimeout(() => {
        toast.classList.remove('translate-x-12', 'opacity-0');
    }, 10);

    // Auto-remove toast
    setTimeout(() => {
        toast.classList.add('translate-x-12', 'opacity-0');
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 4000);
}
