function g(id) {
	return document.getElementById(id);
}

const excludeKey = "excludes";

async function getString(id) {
	return new Promise((resolve) => {
		chrome.storage.sync.get([id], function(result) {
			resolve(result[id]);
		});
	});
}

async function setString(id, value) {
	return new Promise((resolve, reject) => {
		chrome.storage.sync.set({ [id]: value }, function() {
			if (chrome.runtime.lastError) {
				reject(new Error(chrome.runtime.lastError.message));
			} else {
				resolve();
			}
		});
	});
}

function updateCount() {
	const raw = g("excludes").value || "";
	const count = raw.split("\n").map(l => l.trim()).filter(l => l.length > 0).length;
	g("exclude-count").textContent = count + " trang";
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
	}, 2000);
}

document.addEventListener("DOMContentLoaded", async function() {
	var excludeData = await getString(excludeKey);
	if (excludeData) {
		g("excludes").value = excludeData;
	}
	updateCount();

	g("excludes").addEventListener("input", updateCount);

	g("save").addEventListener("click", async function() {
		var data = g("excludes").value;
		try {
			await setString(excludeKey, data);
			updateCount();
			showMessage("Đã lưu thành công.");
		} catch (err) {
			showMessage("Lưu thất bại: " + err.message, true);
		}
	});

	g("addCurrent").addEventListener("click", function() {
		chrome.tabs.query({ active: true }, function(tabs) {
			var candidate = tabs.find(t => t.url && t.url.startsWith("http"));
			if (!candidate) {
				showMessage("Không tìm thấy trang web đang mở.", true);
				return;
			}
			var domain = new URL(candidate.url).hostname;
			var excludeField = g("excludes");
			var currentExcludes = excludeField.value.trim().split("\n").map(l => l.trim()).filter(line => line !== "");
			if (!currentExcludes.includes(domain)) {
				currentExcludes.push(domain);
				excludeField.value = currentExcludes.join("\n");
			}
			setString(excludeKey, excludeField.value).then(() => {
				updateCount();
				showMessage("Đã thêm " + domain);
			}).catch((err) => {
				showMessage("Lưu thất bại: " + err.message, true);
			});
		});
	});
});
