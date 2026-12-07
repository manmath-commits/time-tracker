// localStorage access. The user can read and change anything kept here, so a server must not trust it.
export const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key)) || null; } catch (e) { return null; } };
export const writeJson = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } };
export const readRaw = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
export const writeRaw = (key, value) => { try { localStorage.setItem(key, value); } catch (e) {} };
export const remove = (key) => { try { localStorage.removeItem(key); } catch (e) {} };
