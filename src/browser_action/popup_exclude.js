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
	return new Promise((resolve) => {
		chrome.storage.sync.set({ [id]: value }, function() {
			resolve();
		});
	});
}

function updateCount() {
	const raw = g("excludes").value || "";
	const count = raw.split("\n").map(l => l.trim()).filter(l => l.length > 0).length;
	g("exclude-count").textContent = count + " trang";
}

function showMessage(msg) {
	const msgBox = g("message");
	msgBox.style.display = "block";
	msgBox.textContent = msg;
	setTimeout(function() {
		msgBox.style.display = "none";
	}, 1500);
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
		await setString(excludeKey, data);
		updateCount();
		showMessage("Đã lưu thành công.");
	});

	g("addCurrent").addEventListener("click", function() {
		chrome.tabs.query({ active: true }, function(tabs) {
			var candidate = tabs.find(t => t.url && t.url.startsWith("http"));
			if (!candidate) {
				showMessage("Không tìm thấy trang web đang mở.");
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
			});
		});
	});
});
