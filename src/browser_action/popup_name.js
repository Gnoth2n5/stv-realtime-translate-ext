function g(id) {
	return document.getElementById(id);
}

const nameKey = "namedata";

async function getNamedata() {
	return new Promise((resolve) => {
		chrome.storage.local.get([nameKey], function(localRes) {
			if (!chrome.runtime.lastError && typeof localRes[nameKey] === "string") {
				resolve(localRes[nameKey]);
				return;
			}
			chrome.storage.sync.get([nameKey], function(syncRes) {
				var syncVal = (!chrome.runtime.lastError && typeof syncRes[nameKey] === "string") ? syncRes[nameKey] : "";
				if (syncVal) {
					chrome.storage.local.set({ [nameKey]: syncVal }, function() {
						void chrome.runtime.lastError;
					});
				}
				resolve(syncVal);
			});
		});
	});
}

async function setNamedata(value) {
	return new Promise((resolve, reject) => {
		chrome.storage.local.set({ [nameKey]: value }, function() {
			if (chrome.runtime.lastError) {
				reject(new Error(chrome.runtime.lastError.message));
			} else {
				resolve();
			}
		});
	});
}

function updateCount() {
	const raw = g("name").value || "";
	const count = raw.split("\n").map(l => l.trim()).filter(l => l.includes("=")).length;
	g("name-count").textContent = count + " mục";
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
	var namedata = await getNamedata();
	if (namedata) {
		g("name").value = namedata;
	}
	updateCount();

	g("name").addEventListener("input", updateCount);
	g("save").addEventListener("click", async function() {
		var data = g("name").value;
		try {
			await setNamedata(data);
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
