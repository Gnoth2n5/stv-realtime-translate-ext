function g(id) {
	return document.getElementById(id);
}

const nameKey = "namedata";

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
	const raw = g("name").value || "";
	const count = raw.split("\n").map(l => l.trim()).filter(l => l.includes("=")).length;
	g("name-count").textContent = count + " mục";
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
	var namedata = await getString(nameKey);
	if (namedata) {
		g("name").value = namedata;
	}
	updateCount();

	g("name").addEventListener("input", updateCount);
	g("save").addEventListener("click", async function() {
		var data = g("name").value;
		await setString(nameKey, data);
		updateCount();
		showMessage("Đã lưu thành công.");
	});
	g("close").addEventListener("click", function() {
		window.close();
	});
});
