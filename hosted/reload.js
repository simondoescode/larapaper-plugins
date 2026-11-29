function waitForState(worker, target) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => finish(new Error('The app update timed out. Try again.')), 120000);
        function finish(error) {
            clearTimeout(timeout);
            worker.removeEventListener('statechange', check);
            if (error) reject(error);
            else resolve();
        }
        function check() {
            if (worker.state === target || (target === 'installed' && ['activating', 'activated'].includes(worker.state))) finish();
            else if (worker.state === 'redundant') finish(new Error('Could not install the app update. Try again.'));
        }
        worker.addEventListener('statechange', check);
        check();
    });
}

function refresh(worker) {
    return new Promise((resolve, reject) => {
        const channel = new MessageChannel();
        const timeout = setTimeout(() => finish(new Error('The cache refresh timed out. Try again.')), 120000);
        function finish(error) {
            clearTimeout(timeout);
            channel.port1.close();
            if (error) reject(error);
            else resolve();
        }
        channel.port1.onmessage = ({ data }) => finish(data?.ok ? undefined : new Error(data?.error || 'Could not refresh the app cache.'));
        try {
            worker.postMessage({ type: 'REFRESH_APP_CACHE' }, [channel.port2]);
        } catch (error) {
            finish(error);
        }
    });
}

export async function reloadApp() {
    if (!navigator.onLine) throw new Error('You are offline. Reconnect before refreshing the app cache.');
    if (!('serviceWorker' in navigator)) throw new Error('Offline app caching is unavailable in this browser.');
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) throw new Error('The offline app is still being installed. Try again shortly.');
    await registration.update();
    const installing = registration.installing;
    if (installing) await waitForState(installing, 'installed');
    const waiting = registration.waiting;
    if (waiting) {
        const activated = waitForState(waiting, 'activated');
        waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
        await activated;
    }
    const active = registration.active;
    if (!active) throw new Error('The offline app is still being installed. Try again shortly.');
    if (active.state !== 'activated') await waitForState(active, 'activated');
    await refresh(active);
    // Never clear IndexedDB, localStorage or the active folder session.
    location.reload();
}
