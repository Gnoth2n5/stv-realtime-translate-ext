function g(id) {
	return document.getElementById(id);
}

const nameKey = "namedata";
const scopedKey = "scopedNamedata";

let activeTabMode = "global"; // "global" | "scoped"
let globalDraft = "";
let scopedDrafts = {};
let currentScopeKey = "";
let activeBrowserScope = { scopeKey: "", scopeLabel: "" };

async function loadAllNames() {
	return new Promise((resolve) => {
		chrome.storage.local.get([nameKey, scopedKey], function(localRes) {
			const localData = (!chrome.runtime.lastError && localRes) ? localRes : {};
			const scoped = (localData[scopedKey] && typeof localData[scopedKey] === "object") ? { ...localData[scopedKey] } : {};
			if (typeof localData[nameKey] === "string") {
				resolve({ global: localData[nameKey], scoped });
				return;
			}
			chrome.storage.sync.get([nameKey], function(syncRes) {
				const syncVal = (!chrome.runtime.lastError && typeof syncRes[nameKey] === "string") ? syncRes[nameKey] : "";
				if (syncVal) {
					chrome.storage.local.set({ [nameKey]: syncVal }, function() {
						void chrome.runtime.lastError;
					});
				}
				resolve({ global: syncVal, scoped });
			});
		});
	});
}

async function detectCurrentTabScope() {
	return new Promise((resolve) => {
		chrome.tabs.query({ active: true }, function(tabs) {
			const candidate = (tabs || []).find(t => t.url && t.url.startsWith("http"));
			if (!candidate) {
				resolve({ scopeKey: "", scopeLabel: "" });
				return;
			}
			chrome.runtime.sendMessage({ type: "getNameScope", url: candidate.url }, function(resp) {
				if (chrome.runtime.lastError || !resp || !resp.scopeKey) {
					resolve({ scopeKey: "", scopeLabel: "" });
				} else {
					resolve(resp);
				}
			});
		});
	});
}

async function saveAllNames() {
	saveCurrentEditorToDraft();
	const cleanScoped = {};
	for (const [k, v] of Object.entries(scopedDrafts)) {
		if (typeof v === "string" && v.trim().length > 0) {
			cleanScoped[k] = v;
		}
	}
	return new Promise((resolve, reject) => {
		chrome.storage.local.set({
			[nameKey]: globalDraft,
			[scopedKey]: cleanScoped
		}, function() {
			if (chrome.runtime.lastError) {
				reject(new Error(chrome.runtime.lastError.message));
			} else {
				scopedDrafts = cleanScoped;
				resolve();
			}
		});
	});
}

function saveCurrentEditorToDraft() {
	const text = g("name").value || "";
	if (activeTabMode === "global") {
		globalDraft = text;
	} else if (currentScopeKey) {
		scopedDrafts[currentScopeKey] = text;
	}
}

function parseEditorEntries(raw) {
	const entries = [];
	const lines = (raw || "").split(/\r?\n/);
	for (let i = 0; i < lines.length; i++) {
		const trimmed = lines[i].trim();
		if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) continue;
		const clean = trimmed.startsWith("$") ? trimmed.slice(1).trim() : trimmed;
		const eqIdx = clean.indexOf("=");
		if (eqIdx <= 0) continue;
		const src = clean.slice(0, eqIdx).trim();
		const dst = clean.slice(eqIdx + 1).trim();
		if (src && dst) {
			entries.push({ lineIndex: i, src, dst });
		}
	}
	return entries;
}

function updateCount() {
	const raw = g("name").value || "";
	const entries = parseEditorEntries(raw);
	g("name-count").textContent = entries.length + " mục";
}

function renderSearchResults() {
	const query = (g("name-search").value || "").trim().toLowerCase();
	const box = g("search-results");
	if (!query) {
		box.style.display = "none";
		box.innerHTML = "";
		return;
	}
	const entries = parseEditorEntries(g("name").value || "");
	const matched = entries.filter(e => e.src.toLowerCase().includes(query) || e.dst.toLowerCase().includes(query));
	box.innerHTML = "";
	box.style.display = "flex";
	if (matched.length === 0) {
		const empty = document.createElement("span");
		empty.className = "helper-text";
		empty.textContent = "Không tìm thấy mục nào khớp.";
		box.appendChild(empty);
		return;
	}
	matched.slice(0, 40).forEach((entry) => {
		const chip = document.createElement("span");
		chip.className = "search-chip";
		chip.textContent = `${entry.src} = ${entry.dst}`;
		const delBtn = document.createElement("button");
		delBtn.type = "button";
		delBtn.title = "Xóa dòng này";
		delBtn.textContent = "×";
		delBtn.addEventListener("click", () => {
			const lines = (g("name").value || "").split(/\r?\n/);
			lines.splice(entry.lineIndex, 1);
			g("name").value = lines.join("\n");
			saveCurrentEditorToDraft();
			updateCount();
			renderSearchResults();
		});
		chip.appendChild(delBtn);
		box.appendChild(chip);
	});
}

function renderScopeDropdown() {
	const select = g("scope-select");
	select.innerHTML = "";
	const keys = new Set(Object.keys(scopedDrafts));
	if (activeBrowserScope.scopeKey) {
		keys.add(activeBrowserScope.scopeKey);
	}
	const keyList = Array.from(keys);
	if (keyList.length === 0) {
		const opt = document.createElement("option");
		opt.value = "";
		opt.textContent = "Chưa có truyện/trang nào";
		select.appendChild(opt);
		select.disabled = true;
		g("btn-delete-scope").disabled = true;
		currentScopeKey = "";
		return;
	}
	select.disabled = false;
	g("btn-delete-scope").disabled = false;
	if (!currentScopeKey || !keys.has(currentScopeKey)) {
		currentScopeKey = activeBrowserScope.scopeKey || keyList[0];
	}
	keyList.forEach((k) => {
		const opt = document.createElement("option");
		opt.value = k;
		let label = k.replace(/^book:/, "Truyện: ").replace(/^site:/, "Trang: ");
		if (activeBrowserScope.scopeKey && k === activeBrowserScope.scopeKey) {
			label += " (Trang hiện tại)";
		}
		opt.textContent = label;
		select.appendChild(opt);
	});
	select.value = currentScopeKey;
}

function loadActiveEditor() {
	if (activeTabMode === "global") {
		g("scope-bar").style.display = "none";
		g("name").disabled = false;
		g("name").value = globalDraft;
	} else {
		g("scope-bar").style.display = "flex";
		renderScopeDropdown();
		if (currentScopeKey) {
			g("name").disabled = false;
			g("name").value = scopedDrafts[currentScopeKey] || "";
		} else {
			g("name").disabled = true;
			g("name").value = "";
		}
	}
	updateCount();
	renderSearchResults();
}

function normalizeEditorText() {
	const raw = g("name").value || "";
	const entries = parseEditorEntries(raw);
	const map = new Map();
	for (const e of entries) {
		if (map.has(e.src)) map.delete(e.src);
		map.set(e.src, e.dst);
	}
	const sorted = Array.from(map.entries()).sort((a, b) => b[0].length - a[0].length);
	g("name").value = sorted.map(([src, dst]) => `${src}=${dst}`).join("\n");
	saveCurrentEditorToDraft();
	updateCount();
	renderSearchResults();
	showMessage(`Đã chuẩn hóa (${sorted.length} mục, xếp dài → ngắn).`);
}

function showMessage(msg, isError) {
	const msgBox = g("message");
	msgBox.style.display = "block";
	msgBox.textContent = msg;
	if (isError) {
		msgBox.style.color = "#b91c1c";
		msgBox.style.background = "#fef2f2";
		msgBox.style.borderColor = "#fecaca";
	} else {
		msgBox.style.color = "#047857";
		msgBox.style.background = "#ecfdf5";
		msgBox.style.borderColor = "#a7f3d0";
	}
	setTimeout(function() {
		msgBox.style.display = "none";
	}, 2200);
}

document.addEventListener("DOMContentLoaded", async function() {
	const [allNames, tabScope] = await Promise.all([loadAllNames(), detectCurrentTabScope()]);
	globalDraft = allNames.global || "";
	scopedDrafts = allNames.scoped || {};
	activeBrowserScope = tabScope;
	currentScopeKey = tabScope.scopeKey || "";
	loadActiveEditor();

	g("tab-global").addEventListener("click", function() {
		if (activeTabMode === "global") return;
		saveCurrentEditorToDraft();
		activeTabMode = "global";
		g("tab-global").classList.add("active");
		g("tab-scoped").classList.remove("active");
		loadActiveEditor();
	});

	g("tab-scoped").addEventListener("click", function() {
		if (activeTabMode === "scoped") return;
		saveCurrentEditorToDraft();
		activeTabMode = "scoped";
		g("tab-scoped").classList.add("active");
		g("tab-global").classList.remove("active");
		loadActiveEditor();
	});

	g("scope-select").addEventListener("change", function() {
		saveCurrentEditorToDraft();
		currentScopeKey = this.value;
		loadActiveEditor();
	});

	g("btn-delete-scope").addEventListener("click", async function() {
		if (!currentScopeKey) return;
		delete scopedDrafts[currentScopeKey];
		currentScopeKey = "";
		loadActiveEditor();
		try {
			await saveAllNames();
			showMessage("Đã xóa danh sách riêng.");
		} catch (err) {
			showMessage("Xóa thất bại: " + err.message, true);
		}
	});

	g("name").addEventListener("input", function() {
		saveCurrentEditorToDraft();
		updateCount();
		renderSearchResults();
	});

	g("name-search").addEventListener("input", renderSearchResults);

	g("btn-normalize").addEventListener("click", normalizeEditorText);

	g("btn-export-txt").addEventListener("click", function() {
		const content = g("name").value || "";
		if (!content.trim()) {
			showMessage("Danh sách trống, không có gì để xuất.", true);
			return;
		}
		const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		const dateStr = new Date().toISOString().slice(0, 10);
		const tag = activeTabMode === "global" ? "chung" : (currentScopeKey || "rieng").replace(/[^a-z0-9_-]+/gi, "_");
		a.href = url;
		a.download = `stv-name-${tag}-${dateStr}.txt`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
		showMessage("Đã xuất file .txt.");
	});

	g("btn-import-txt").addEventListener("click", function() {
		g("name-file-input").value = "";
		g("name-file-input").click();
	});

	g("name-file-input").addEventListener("change", function() {
		const file = this.files && this.files[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = function() {
			const importedText = String(reader.result || "").trim();
			if (!importedText) {
				showMessage("File .txt trống.", true);
				return;
			}
			const existing = (g("name").value || "").trim();
			g("name").value = existing ? (existing + "\n" + importedText) : importedText;
			saveCurrentEditorToDraft();
			updateCount();
			renderSearchResults();
			showMessage("Đã nhập file .txt (hãy bấm Lưu để áp dụng).");
		};
		reader.onerror = function() {
			showMessage("Không đọc được file đã chọn.", true);
		};
		reader.readAsText(file, "UTF-8");
	});

	g("save").addEventListener("click", async function() {
		try {
			await saveAllNames();
			updateCount();
			showMessage("Đã lưu thành công.");
		} catch (err) {
			showMessage("Lưu thất bại: " + err.message, true);
		}
	});
	g("close").addEventListener("click", function() {
		window.close();
	});
});
