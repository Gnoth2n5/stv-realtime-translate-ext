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

async function appendNamedata(name) {
	var olddata = await getNamedata();
	if (olddata) {
		olddata += "\n" + name;
	} else {
		olddata = name;
	}
	await setNamedata(olddata);
}

function parseQuery() {
	var query = location.search.substring(1);
	var vars = query.split("&");
	var result = {};
	for (var i = 0; i < vars.length; i++) {
		if (!vars[i]) continue;
		var eqIdx = vars[i].indexOf("=");
		if (eqIdx < 0) continue;
		var k = vars[i].slice(0, eqIdx);
		var v = vars[i].slice(eqIdx + 1);
		result[k] = decodeURIComponent(v);
	}
	return result;
}

document.addEventListener("DOMContentLoaded", async function() {
	g("save").addEventListener("click", function() {
		var data = g("name").value.trim();
		if (!data) {
			window.close();
			return;
		}
		appendNamedata(data).then(() => {
			window.close();
		}).catch((err) => {
			console.error("Failed to save namedata:", err);
		});
	});
	g("cancel").addEventListener("click", function() {
		window.close();
	});
	var query = parseQuery();
	if (query.text) {
		g("name").value = query.text + "=" + (query.trans || "");
	}
});
