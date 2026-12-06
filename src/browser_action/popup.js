function g(id) {
	return document.getElementById(id);
}

var DEFAULT_SETTINGS = {
	enable: "true",
	heightauto: "true",
	widthauto: "false",
	scaleauto: "true",
	enablescript: "true",
	strictarial: "false",
	showbtn: "false",
	delaytrans: 120,
	delaymutation: 200,
	server: "comic.sangtacvietcdn.xyz/tsm.php?cdn=",
	defaultProfile: "auto",
	siteProfiles: {},
	excludes: ""
};

var checkboxIds = [
	"enable",
	"heightauto",
	"widthauto",
	"scaleauto",
	"enablescript",
	"strictarial",
	"showbtn"
];

var activeTabId = null;
var activeHostname = "";
var currentExcludesList = [];

function setSetting(id, value) {
	var obj = {};
	obj[id] = value ? "true" : "false";
	chrome.storage.sync.set(obj);
}

function openNameManager() {
	window.open("name_window.html", "extension_popup", "width=540,height=640,status=no,scrollbars=yes,resizable=yes");
}

function openExcludeManager() {
	window.open("exclude_window.html", "extension_popup", "width=460,height=560,status=no,scrollbars=yes,resizable=yes");
}

function openCacheManager() {
	window.open("cache_window.html", "extension_cache_popup", "width=500,height=600,status=no,scrollbars=yes,resizable=yes");
}

function parseExcludes(raw) {
	return (raw || "")
		.split("\n")
		.map(function(line) { return line.trim(); })
		.filter(function(line) { return line.length > 0; });
}

function updateExcludeButton() {
	var btn = g("btn-toggle-exclude");
	if (!activeHostname) {
		btn.disabled = true;
		btn.textContent = "Không khả dụng";
		return;
	}
	btn.disabled = false;
	var excluded = currentExcludesList.indexOf(activeHostname) >= 0;
	if (excluded) {
		btn.textContent = "Bỏ ngoại lệ";
		btn.className = "btn btn-danger-outline btn-sm";
	} else {
		btn.textContent = "Thêm ngoại lệ";
		btn.className = "btn btn-secondary btn-sm";
	}
}

function renderPageStatus(status) {
	var badge = g("page-status-badge");
	var translateBtn = g("btn-translate-now");
	var restoreBtn = g("btn-restore-original");
	var profileHint = g("effective-profile-hint");
	var siteProfileSelect = g("site-profile");

	if (!status) {
		badge.textContent = "Chưa kết nối";
		badge.className = "badge badge-idle";
		translateBtn.disabled = true;
		restoreBtn.disabled = true;
		siteProfileSelect.disabled = true;
		profileHint.textContent = "Tải lại trang web để điều khiển";
		return;
	}

	siteProfileSelect.disabled = false;
	siteProfileSelect.value = status.siteOverride || "auto";

	var profileLabel = status.effectiveProfile === "novel" ? "Truyện (STV)" : "Văn bản thường";
	profileHint.textContent = "Đang áp dụng: " + profileLabel;

	if (status.isExcluded) {
		badge.textContent = "Đang ngoại lệ";
		badge.className = "badge badge-excluded";
	} else if (status.pageState === "translating") {
		badge.textContent = "Đang dịch...";
		badge.className = "badge badge-translating";
	} else if (status.pageState === "translated") {
		badge.textContent = "Đã dịch";
		badge.className = "badge badge-translated";
	} else if (status.pageState === "original") {
		badge.textContent = "Đang xem gốc";
		badge.className = "badge badge-original";
	} else {
		badge.textContent = "Chưa dịch";
		badge.className = "badge badge-idle";
	}

	translateBtn.disabled = status.pageState === "translating";
	translateBtn.textContent = (status.pageState === "original" || status.pageState === "translated")
		? "Dịch lại"
		: "Dịch ngay";

	restoreBtn.disabled = status.pageState !== "translated" && status.trackedCount === 0;
	if (status.pageState === "original") {
		restoreBtn.disabled = true;
	}
}

function refreshCacheStats() {
	chrome.runtime.sendMessage({ type: "getCacheStats" }, function(resp) {
		if (chrome.runtime.lastError || !resp || !resp.ok) {
			g("cache-stats").textContent = "Không khả dụng";
			return;
		}
		g("cache-stats").textContent = resp.l2Count + " cụm đã lưu lâu dài";
	});
}

function refreshActiveTabStatus() {
	chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
		var tab = tabs && tabs[0];
		if (!tab || !tab.id) {
			g("current-host").textContent = "Không xác định tab";
			renderPageStatus(null);
			updateExcludeButton();
			return;
		}
		activeTabId = tab.id;
		try {
			var parsed = new URL(tab.url || "");
			if (parsed.protocol === "http:" || parsed.protocol === "https:") {
				activeHostname = parsed.hostname;
				g("current-host").textContent = activeHostname;
			} else {
				activeHostname = "";
				g("current-host").textContent = "Trang hệ thống";
			}
		} catch (e) {
			activeHostname = "";
			g("current-host").textContent = "Không khả dụng";
		}
		updateExcludeButton();

		if (!activeHostname) {
			renderPageStatus(null);
			return;
		}

		chrome.tabs.sendMessage(activeTabId, { type: "getPageStatus" }, { frameId: 0 }, function(resp) {
			if (chrome.runtime.lastError || !resp) {
				renderPageStatus(null);
			} else {
				renderPageStatus(resp);
			}
		});
	});
}

document.addEventListener("DOMContentLoaded", function() {
	var keys = Object.keys(DEFAULT_SETTINGS);
	chrome.storage.sync.get(keys, function(result) {
		for (var i = 0; i < checkboxIds.length; i++) {
			var id = checkboxIds[i];
			var val = result[id] !== undefined ? result[id] : DEFAULT_SETTINGS[id];
			g(id).checked = val === "true" || val === true;
		}

		g("delaytrans").value = result.delaytrans || DEFAULT_SETTINGS.delaytrans;
		g("delaymutation").value = result.delaymutation || DEFAULT_SETTINGS.delaymutation;
		g("server").value = result.server || DEFAULT_SETTINGS.server;
		g("defaultProfile").value = result.defaultProfile || DEFAULT_SETTINGS.defaultProfile;
		currentExcludesList = parseExcludes(result.excludes);
		updateExcludeButton();
	});

	for (var i = 0; i < checkboxIds.length; i++) {
		g(checkboxIds[i]).addEventListener("change", function() {
			setSetting(this.id, this.checked);
		});
	}

	g("delaymutation").addEventListener("change", function() {
		var val = parseInt(this.value, 10);
		if (isNaN(val) || val < 20) val = 20;
		this.value = val;
		chrome.storage.sync.set({ delaymutation: val });
	});

	g("delaytrans").addEventListener("change", function() {
		var val = parseInt(this.value, 10);
		if (isNaN(val) || val < 30) val = 30;
		this.value = val;
		chrome.storage.sync.set({ delaytrans: val });
	});

	g("server").addEventListener("change", function() {
		chrome.storage.sync.set({ server: this.value });
	});

	g("defaultProfile").addEventListener("change", function() {
		chrome.storage.sync.set({ defaultProfile: this.value }, function() {
			setTimeout(refreshActiveTabStatus, 120);
		});
	});

	g("site-profile").addEventListener("change", function() {
		if (!activeHostname) return;
		var chosen = this.value;
		chrome.storage.sync.get(["siteProfiles"], function(result) {
			var map = (result.siteProfiles && typeof result.siteProfiles === "object") ? result.siteProfiles : {};
			if (chosen === "auto") {
				delete map[activeHostname];
			} else {
				map[activeHostname] = chosen;
			}
			chrome.storage.sync.set({ siteProfiles: map }, function() {
				if (activeTabId) {
					chrome.tabs.sendMessage(activeTabId, {
						type: "setSiteProfile",
						profile: chosen,
						retranslate: true
					}, { frameId: 0 }, function() {
						void chrome.runtime.lastError;
						setTimeout(refreshActiveTabStatus, 250);
					});
				}
			});
		});
	});

	g("btn-translate-now").addEventListener("click", function() {
		if (!activeTabId) return;
		chrome.tabs.sendMessage(activeTabId, { type: "translatePage" }, { frameId: 0 }, function() {
			void chrome.runtime.lastError;
			setTimeout(refreshActiveTabStatus, 250);
		});
	});

	g("btn-restore-original").addEventListener("click", function() {
		if (!activeTabId) return;
		chrome.tabs.sendMessage(activeTabId, { type: "restoreOriginal" }, { frameId: 0 }, function() {
			void chrome.runtime.lastError;
			refreshActiveTabStatus();
		});
	});

	g("btn-toggle-exclude").addEventListener("click", function() {
		if (!activeHostname) return;
		var idx = currentExcludesList.indexOf(activeHostname);
		if (idx >= 0) {
			currentExcludesList.splice(idx, 1);
		} else {
			currentExcludesList.push(activeHostname);
		}
		var serialized = currentExcludesList.join("\n");
		chrome.storage.sync.set({ excludes: serialized }, function() {
			updateExcludeButton();
			setTimeout(refreshActiveTabStatus, 120);
		});
	});

	g("openname").addEventListener("click", openNameManager);
	g("openexclude").addEventListener("click", openExcludeManager);
	g("btn-manage-cache").addEventListener("click", openCacheManager);

	g("btn-clear-cache").addEventListener("click", function() {
		var btn = this;
		btn.disabled = true;
		chrome.runtime.sendMessage({ type: "clearTranslationCache" }, function() {
			void chrome.runtime.lastError;
			btn.disabled = false;
			g("cache-stats").textContent = "Đã xóa sạch cache!";
			setTimeout(refreshCacheStats, 1200);
		});
	});

	chrome.runtime.onMessage.addListener(function(message, sender) {
		if (
			message &&
			message.type === "pageStatusUpdated" &&
			message.status &&
			sender &&
			sender.tab &&
			sender.tab.id === activeTabId &&
			(sender.frameId === 0 || sender.frameId === undefined)
		) {
			renderPageStatus(message.status);
		}
	});

	chrome.storage.onChanged.addListener(function(changes, areaName) {
		if (areaName !== "sync") return;
		if (changes.excludes) {
			currentExcludesList = parseExcludes(changes.excludes.newValue);
			updateExcludeButton();
			setTimeout(refreshActiveTabStatus, 80);
		}
	});

	refreshCacheStats();
	refreshActiveTabStatus();
});
