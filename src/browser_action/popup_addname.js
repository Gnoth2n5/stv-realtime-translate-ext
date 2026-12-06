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

async function appendNamedata(name) {
	var olddata = await getString(nameKey);
	if (olddata) {
		olddata += "\n" + name;
	} else {
		olddata = name;
	}
	await setString(nameKey, olddata);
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
