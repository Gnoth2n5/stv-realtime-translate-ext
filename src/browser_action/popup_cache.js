function g(id) {
	return document.getElementById(id);
}

function showMessage(msg, isError) {
	var msgBox = g("message");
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
	}, 2600);
}

function refreshStats() {
	chrome.runtime.sendMessage({ type: "getCacheStats" }, function(resp) {
		if (chrome.runtime.lastError || !resp || !resp.ok) {
			g("cache-count").textContent = "-- mục";
			return;
		}
		g("cache-count").textContent = resp.l2Count + " mục";
	});
}

function runImport(rawText) {
	var parsed;
	try {
		parsed = JSON.parse(rawText);
	} catch (e) {
		showMessage("JSON không hợp lệ: " + e.message, true);
		return;
	}
	var replaceExisting = g("replace-existing").checked;
	chrome.runtime.sendMessage({
		type: "importTranslationCache",
		payload: parsed,
		replaceExisting: replaceExisting
	}, function(resp) {
		if (chrome.runtime.lastError || !resp || !resp.ok) {
			showMessage("Nhập cache thất bại: " + ((resp && resp.error) || "Lỗi không xác định"), true);
			return;
		}
		refreshStats();
		showMessage("Đã nhập " + resp.importedCount + " mục (bỏ qua " + resp.skippedCount + "). Tổng: " + resp.totalCount + " mục.");
	});
}

document.addEventListener("DOMContentLoaded", function() {
	refreshStats();

	g("btn-export-file").addEventListener("click", function() {
		chrome.runtime.sendMessage({ type: "exportTranslationCache" }, function(resp) {
			if (chrome.runtime.lastError || !resp || !resp.ok || !resp.data) {
				showMessage("Xuất cache thất bại.", true);
				return;
			}
			var jsonStr = JSON.stringify(resp.data, null, 2);
			var blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
			var url = URL.createObjectURL(blob);
			var a = document.createElement("a");
			var dateStr = new Date().toISOString().slice(0, 10);
			a.href = url;
			a.download = "stv-translation-cache-" + dateStr + ".json";
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
			showMessage("Đã xuất " + resp.data.count + " mục ra file JSON.");
		});
	});

	g("btn-choose-file").addEventListener("click", function() {
		g("cache-file-input").value = "";
		g("cache-file-input").click();
	});

	g("cache-file-input").addEventListener("change", function() {
		var file = this.files && this.files[0];
		if (!file) return;
		var reader = new FileReader();
		reader.onload = function() {
			runImport(String(reader.result || ""));
		};
		reader.onerror = function() {
			showMessage("Không đọc được file đã chọn.", true);
		};
		reader.readAsText(file, "UTF-8");
	});

	g("btn-import-text").addEventListener("click", function() {
		var text = (g("json-input").value || "").trim();
		if (!text) {
			showMessage("Vui lòng dán nội dung JSON trước khi nhập.", true);
			return;
		}
		runImport(text);
	});

	g("btn-clear-all").addEventListener("click", function() {
		chrome.runtime.sendMessage({ type: "clearTranslationCache" }, function(resp) {
			if (chrome.runtime.lastError || !resp || !resp.ok) {
				showMessage("Xóa cache thất bại.", true);
				return;
			}
			refreshStats();
			showMessage("Đã xóa toàn bộ cache.");
		});
	});
});
