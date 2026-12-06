function g(i){
	return document.getElementById(i);
}
function q(i){
	return document.querySelectorAll(i);
}
function checkOverflow(el,stl)
{
	stl = stl || getComputedStyle(el)
    var curOverflow = stl.overflow;
    if(curOverflow == "auto" || curOverflow=="hidden" ){
   		return false;
    }
    return el.clientWidth < el.scrollWidth || el.clientHeight < el.scrollHeight;
}
function isIgnore(el){
	if(!el) return false;
	if(el.id=="surf-menubar" || el.id=="mainbar" || el.id=="stv-floating-widget" || el.id=="stv-comic-btn" || el.id=="manga-reader-overlay" || el.id=="stv-name-modal"){
		return true;
	}
	return false;
}

var isTopFrame = (window === window.top);
var pageTranslationState = "idle"; // "idle" | "translating" | "translated" | "original"
var isUserRestoredOriginal = false;
var isPageExcluded = false;
var trackedTextNodes = new Set();
var trackedAttrElements = new Set();
var effectiveProfileCache = null;
var isKnownNovelSiteFlag = null;
var floatingWidgetHost = null;
var floatingWidgetEls = null;
var isApplyingOwnDomChanges = false;
var standardObserverAttached = false;
var isStandardTranslating = false;
var pendingStandardRetranslate = false;

function buildPageStatusPayload(profile) {
	var host = location.hostname;
	return {
		hostname: host,
		effectiveProfile: profile || effectiveProfileCache || getEffectiveProfileSync(),
		siteOverride: (setting.siteProfiles && setting.siteProfiles[host]) || "auto",
		defaultProfile: setting.defaultProfile,
		pageState: pageTranslationState,
		isExcluded: isPageExcluded,
		trackedCount: trackedTextNodes.size + trackedAttrElements.size
	};
}

function notifyPageStatusChanged() {
	if (!isTopFrame) return;
	try {
		chrome.runtime.sendMessage({
			type: "pageStatusUpdated",
			status: buildPageStatusPayload()
		}, function() {
			void chrome.runtime.lastError;
		});
	} catch (e) {}
}

function getEffectiveProfileSync() {
	var host = location.hostname;
	var override = (setting.siteProfiles && setting.siteProfiles[host]) || "auto";
	if (override === "novel" || override === "standard") {
		effectiveProfileCache = override;
		return override;
	}
	if (setting.defaultProfile === "novel" || setting.defaultProfile === "standard") {
		effectiveProfileCache = setting.defaultProfile;
		return setting.defaultProfile;
	}
	if (isKnownNovelSiteFlag === true) {
		effectiveProfileCache = "novel";
		return "novel";
	}
	if (effectiveProfileCache) {
		return effectiveProfileCache;
	}
	effectiveProfileCache = "standard";
	return "standard";
}

async function resolveEffectiveProfile() {
	var host = location.hostname;
	var override = (setting.siteProfiles && setting.siteProfiles[host]) || "auto";
	if (override === "novel" || override === "standard") {
		effectiveProfileCache = override;
		return override;
	}
	if (setting.defaultProfile === "novel" || setting.defaultProfile === "standard") {
		effectiveProfileCache = setting.defaultProfile;
		return setting.defaultProfile;
	}
	if (isKnownNovelSiteFlag === null) {
		try {
			var res = await new Promise(function(resolve) {
				chrome.runtime.sendMessage({ type: "detectNovelSite", url: location.href }, function(resp) {
					if (chrome.runtime.lastError) {
						resolve({ isNovel: false });
					} else {
						resolve(resp || { isNovel: false });
					}
				});
			});
			isKnownNovelSiteFlag = Boolean(res && res.isNovel);
			if (res && typeof res.scopeKey === "string" && res.scopeKey) {
				if (currentNameScopeKey !== res.scopeKey) {
					currentNameScopeKey = res.scopeKey;
					currentNameScopeLabel = res.scopeLabel || location.hostname;
					activeNameRules = null;
				}
			}
		} catch (e) {
			isKnownNovelSiteFlag = false;
		}
	}
	if (isKnownNovelSiteFlag) {
		effectiveProfileCache = "novel";
		return "novel";
	}
	effectiveProfileCache = "standard";
	return "standard";
}

function updateFloatingWidgetUI() {
	notifyPageStatusChanged();
	if (!floatingWidgetEls) return;
	var profile = effectiveProfileCache || getEffectiveProfileSync();
	var isNovel = profile === "novel";
	floatingWidgetEls.badge.textContent = isNovel ? "Truyện" : "Thường";
	floatingWidgetEls.badge.className = "stv-badge " + (isNovel ? "stv-badge-novel" : "stv-badge-standard");

	if (pageTranslationState === "translating") {
		floatingWidgetEls.actionBtn.textContent = "Đang dịch...";
		floatingWidgetEls.actionBtn.disabled = true;
		floatingWidgetEls.actionBtn.className = "stv-btn stv-btn-busy";
	} else if (pageTranslationState === "translated") {
		floatingWidgetEls.actionBtn.textContent = "Khôi phục gốc";
		floatingWidgetEls.actionBtn.disabled = false;
		floatingWidgetEls.actionBtn.className = "stv-btn stv-btn-restore";
	} else {
		floatingWidgetEls.actionBtn.textContent = trackedTextNodes.size > 0 || trackedAttrElements.size > 0 ? "Dịch lại" : "Dịch";
		floatingWidgetEls.actionBtn.disabled = false;
		floatingWidgetEls.actionBtn.className = "stv-btn stv-btn-translate";
	}
}

function removeFloatingWidget() {
	if (floatingWidgetHost && floatingWidgetHost.parentNode) {
		floatingWidgetHost.parentNode.removeChild(floatingWidgetHost);
	}
	floatingWidgetHost = null;
	floatingWidgetEls = null;
}

function showBtn(){
	if (!isTopFrame) return;
	if (floatingWidgetHost && floatingWidgetHost.isConnected) {
		updateFloatingWidgetUI();
		return;
	}
	if (!document.body) return;
	floatingWidgetHost = document.createElement("div");
	floatingWidgetHost.id = "stv-floating-widget";
	floatingWidgetHost.setAttribute("translate", "no");
	floatingWidgetHost.style.cssText = "all: initial; position: fixed; bottom: 20px; right: 16px; z-index: 2147483647;";

	var shadow = floatingWidgetHost.attachShadow({ mode: "open" });
	var style = document.createElement("style");
	style.textContent = [
		":host { all: initial; position: fixed; bottom: 20px; right: 16px; z-index: 2147483647; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; }",
		".stv-pill { display: inline-flex; align-items: center; gap: 6px; padding: 5px 6px 5px 10px; background: rgba(15, 23, 42, 0.92); color: #f8fafc; border-radius: 999px; box-shadow: 0 4px 16px rgba(0,0,0,0.28); border: 1px solid rgba(255,255,255,0.14); backdrop-filter: blur(6px); font-size: 12px; line-height: 1; }",
		".stv-badge { padding: 3px 7px; border-radius: 999px; font-weight: 600; font-size: 11px; letter-spacing: 0.2px; }",
		".stv-badge-novel { background: rgba(16, 185, 129, 0.22); color: #6ee7b7; }",
		".stv-badge-standard { background: rgba(59, 130, 246, 0.25); color: #93c5fd; }",
		".stv-btn { border: none; border-radius: 999px; padding: 6px 12px; font-size: 12px; font-weight: 600; cursor: pointer; transition: opacity 0.15s ease, transform 0.1s ease; font-family: inherit; }",
		".stv-btn:hover:not(:disabled) { opacity: 0.92; }",
		".stv-btn:active:not(:disabled) { transform: scale(0.97); }",
		".stv-btn:disabled { opacity: 0.7; cursor: wait; }",
		".stv-btn-translate { background: #10b981; color: #ffffff; }",
		".stv-btn-restore { background: #f59e0b; color: #111827; }",
		".stv-btn-busy { background: #475569; color: #e2e8f0; }"
	].join("\n");

	var pill = document.createElement("div");
	pill.className = "stv-pill";

	var badge = document.createElement("span");
	badge.className = "stv-badge stv-badge-standard";

	var actionBtn = document.createElement("button");
	actionBtn.type = "button";
	actionBtn.className = "stv-btn stv-btn-translate";
	actionBtn.addEventListener("click", function() {
		if (pageTranslationState === "translated") {
			restoreOriginal();
		} else {
			reapplyOrTranslate();
		}
	});

	pill.appendChild(badge);
	pill.appendChild(actionBtn);
	shadow.appendChild(style);
	shadow.appendChild(pill);
	document.body.appendChild(floatingWidgetHost);

	floatingWidgetEls = { pill: pill, badge: badge, actionBtn: actionBtn };
	updateFloatingWidgetUI();
}
var setting = {
	enable:true,
	heightauto:true,
	widthauto:false,
	scaleauto:true,
	enablescript:true,
	strictarial:false,
	showbtn:false,
	stvserver: "comic.sangtacvietcdn.xyz/tsm.php?cdn=",
	defaultProfile: "auto",
	siteProfiles: {}
}
var namedata = "";
var scopedNamedataMap = {};
var currentNameScopeKey = "";
var currentNameScopeLabel = "";
var activeNameRules = null;

function escapeRegExp(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseNameLines(raw) {
	var list = [];
	var lines = (raw || "").split(/\r?\n/);
	for (var i = 0; i < lines.length; i++) {
		var line = lines[i].trim();
		if (!line || line.charAt(0) === "#" || line.indexOf("//") === 0) continue;
		if (line.charAt(0) === "$") {
			line = line.slice(1).trim();
		}
		var eqIdx = line.indexOf("=");
		if (eqIdx <= 0) continue;
		var src = line.slice(0, eqIdx).trim();
		var rawDst = line.slice(eqIdx + 1).trim();
		if (!src || !rawDst) continue;
		var dst = rawDst;
		if (rawDst.indexOf("/") >= 0) {
			var variants = rawDst.split("/");
			for (var v = 0; v < variants.length; v++) {
				var cand = variants[v].trim();
				if (cand) {
					dst = cand;
					break;
				}
			}
		}
		if (src && dst) {
			list.push({ src: src, dst: dst });
		}
	}
	return list;
}

function rebuildNameRules() {
	var merged = new Map();
	var globalEntries = parseNameLines(namedata);
	for (var i = 0; i < globalEntries.length; i++) {
		merged.set(globalEntries[i].src, globalEntries[i].dst);
	}
	if (currentNameScopeKey && scopedNamedataMap && typeof scopedNamedataMap[currentNameScopeKey] === "string") {
		var scopedEntries = parseNameLines(scopedNamedataMap[currentNameScopeKey]);
		for (var j = 0; j < scopedEntries.length; j++) {
			merged.set(scopedEntries[j].src, scopedEntries[j].dst);
		}
	}
	var pairs = [];
	merged.forEach(function(dst, src) {
		pairs.push({ src: src, dst: dst });
	});
	pairs.sort(function(a, b) {
		return b.src.length - a.src.length;
	});
	activeNameRules = pairs.map(function(p) {
		return {
			src: p.src,
			dst: p.dst,
			regex: new RegExp(escapeRegExp(p.src), "g")
		};
	});
	return activeNameRules;
}

function getActiveNameRules() {
	if (!activeNameRules) {
		return rebuildNameRules();
	}
	return activeNameRules;
}

function hashNameToken(str) {
	var h = 2166136261;
	for (var i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return (h >>> 0).toString(36).toUpperCase().slice(0, 4);
}

function replaceName(text) {
	if (!text) return text;
	var rules = getActiveNameRules();
	if (!rules.length) return text;
	var t = text;
	for (var i = 0; i < rules.length; i++) {
		if (t.indexOf(rules[i].src) !== -1) {
			t = t.replace(rules[i].regex, rules[i].dst);
		}
	}
	return t;
}

function protectNamesForStandard(text) {
	if (!text) return { text: text, replacements: null };
	var rules = getActiveNameRules();
	if (!rules.length) return { text: text, replacements: null };
	var out = text;
	var replacements = [];
	for (var i = 0; i < rules.length; i++) {
		var rule = rules[i];
		if (out.indexOf(rule.src) !== -1) {
			var token = "STVN" + replacements.length + "_" + hashNameToken(rule.src + "=" + rule.dst) + "X";
			out = out.replace(rule.regex, token);
			replacements.push({ token: token, dst: rule.dst });
		}
	}
	return {
		text: out,
		replacements: replacements.length > 0 ? replacements : null
	};
}

function restoreNamesForStandard(text, replacements) {
	if (!text || !replacements || replacements.length === 0) return text;
	var out = text;
	for (var i = 0; i < replacements.length; i++) {
		var r = replacements[i];
		out = out.replace(new RegExp(escapeRegExp(r.token), "gi"), r.dst);
	}
	return out;
}

async function ensureNameScope() {
	if (currentNameScopeKey) return;
	try {
		var res = await new Promise(function(resolve) {
			chrome.runtime.sendMessage({ type: "getNameScope", url: location.href }, function(resp) {
				if (chrome.runtime.lastError) {
					resolve(null);
				} else {
					resolve(resp || null);
				}
			});
		});
		if (res && typeof res.scopeKey === "string" && res.scopeKey) {
			currentNameScopeKey = res.scopeKey;
			currentNameScopeLabel = res.scopeLabel || location.hostname;
			activeNameRules = null;
		}
	} catch (e) {}
}
chrome.storage.sync.get([
		"enable",
		"heightauto",
		"widthauto",
		"scaleauto",
		"enablescript",
		"strictarial",
		"delaytrans",
		"delaymutation",
		"server",
		"showbtn",
		"namedata",
		"excludes",
		"defaultProfile",
		"siteProfiles"
	], function(result) {
	var boolKeys = ["enable", "heightauto", "widthauto", "scaleauto", "enablescript", "strictarial", "showbtn"];
	for (var i = 0; i < boolKeys.length; i++) {
		var key = boolKeys[i];
		if (result[key] !== undefined) {
			setting[key] = result[key] === "true" || result[key] === true;
		}
	}
	if (result["delaytrans"] !== undefined && !isNaN(parseInt(result["delaytrans"], 10))) {
		translateDelay = parseInt(result["delaytrans"], 10);
	}
	if (result["delaymutation"] !== undefined && !isNaN(parseInt(result["delaymutation"], 10))) {
		deferDelay = parseInt(result["delaymutation"], 10);
	}
	if (result["server"]) {
		setting.stvserver = result["server"];
	}
	if (result["defaultProfile"] === "auto" || result["defaultProfile"] === "novel" || result["defaultProfile"] === "standard") {
		setting.defaultProfile = result["defaultProfile"];
	}
	if (result["siteProfiles"] && typeof result["siteProfiles"] === "object") {
		setting.siteProfiles = result["siteProfiles"];
	}
	if (typeof result["excludes"] === "string") {
		var pageDomain = location.hostname;
		var excludes = result["excludes"].split("\n").map(function(e){return e.trim();}).filter(function(e){return e.length>0;});
		if(excludes.indexOf(pageDomain) >= 0){
			isPageExcluded = true;
			setting.enable = false;
		}
	}
	enableRemoveOverflow = !(setting.heightauto === false && setting.widthauto === false && setting.scaleauto === false);

	chrome.storage.local.get(["namedata", "scopedNamedata"], function(localRes) {
		if (!chrome.runtime.lastError && localRes) {
			if (typeof localRes["namedata"] === "string") {
				namedata = localRes["namedata"];
			} else if (typeof result["namedata"] === "string") {
				namedata = result["namedata"];
				if (namedata) {
					chrome.storage.local.set({ namedata: namedata }, function() {
						void chrome.runtime.lastError;
					});
				}
			}
			if (localRes["scopedNamedata"] && typeof localRes["scopedNamedata"] === "object") {
				scopedNamedataMap = localRes["scopedNamedata"];
			}
		} else if (typeof result["namedata"] === "string") {
			namedata = result["namedata"];
		}
		activeNameRules = null;
		ensureNameScope().then(function() {
			if (setting.showbtn && isTopFrame) {
				if (document.body) {
					showBtn();
				} else {
					window.addEventListener("DOMContentLoaded", showBtn, { once: true });
				}
			}
			startScript();
		});
	});
});
function countChild(node) {
	var c=node.children.length;
	for(var i=0;i<node.children.length;i++){
		c += countChild(node.children[i]);
	}
	return c;
}

function removeOverflow(){
	if(setting.heightauto || setting.widthauto)
	q("div:not([calculated]), nav, main:not([calculated]), section:not([calculated])").forEach(function(e){
		e.setAttribute("calculated", "true");
		var stl = getComputedStyle(e);
		if(checkOverflow(e,stl) 
			&& !isIgnore(e)){
			if(setting.heightauto){
				if(stl.maxHeight == 'none'){
					e.style.maxHeight = (parseInt(stl.height) * 2)+"px";
				}
				if(parseInt(stl.height) + "px" == stl.height)
					e.style.minHeight=stl.height;
				if(stl.overflowY == 'auto' || stl.overflowY == 'scroll'){
					
				}else{
					e.style.height="auto";
				}
				
			}
			if(setting.widthauto){
				if(parseInt(stl.width) + "px" == stl.width)
					e.style.minWidth=stl.width;
				e.style.width="auto";
			}
		}
		if(e.tagName=="NAV"){
			e.style.fontSize = (parseInt(stl.fontSize) * 0.75) + "px";
			e.style.overflow = 'hidden';
		}
	});
	if(setting.heightauto || setting.widthauto)
	q("ul").forEach(function(e){
		if(checkOverflow(e) 
			&& !isIgnore(e)){
			var stl = getComputedStyle(e);
			if(setting.heightauto){
				if(parseInt(stl.height) + "px" == stl.height)
					e.style.minHeight=stl.height;
				e.style.height="auto";
			}
			if(setting.widthauto||stl.position == 'absolute'){
				if(parseInt(stl.width) + "px" == stl.width)
					e.style.minWidth=stl.width;
				e.style.width="auto";
			}
		}
		e=e.parentElement;
		if(e&&checkOverflow(e) 
			&& !isIgnore(e)){
			var stl = getComputedStyle(e);
			if(setting.heightauto){
				if(parseInt(stl.height) + "px" == stl.height)
					e.style.minHeight=stl.height;
				if(stl.overflowY == 'auto' || stl.overflowY == 'scroll'){
					
				}else{
					e.style.height="auto";
				}
			}
			if(stl.position == 'absolute'||setting.widthauto){
				if(parseInt(stl.width) + "px" == stl.width)
					e.style.minWidth=stl.width;
				e.style.width="auto";
			}
		}
	});
	if(setting.scaleauto)
	q("pp:not([calculated]),a:not([calculated]),label:not([calculated]),"+
		"button:not([calculated]), [type=\"submit\"]:not([calculated]),"+
		"li:not([calculated]), span:not([calculated]), i:not([calculated]),"+
		"h3:not([calculated]),h2:not([calculated]),h1:not([calculated]),h4:not([calculated])").forEach(function(e){
		e.setAttribute("calculated", "true");
		if(e.tagName=="A"){
			if(!(e.className.match(/btn|click|button/i))){
				if(e.children.length>1){
					return;
				}
			}
		}
		if(e.tagName=="LABEL"){
			if(e.children.length>1){
				return;
			}
		}
		if(e.tagName=="LI"){
			if(countChild(e)<3){
				e.style.whiteSpace = 'nowrap';
			}
			e.style.wordBreak = 'keep-all';
		}
		if(checkOverflow(e) 
			&& !isIgnore(e)){
			var stl = getComputedStyle(e);
			var fontsize = parseInt(stl.fontSize) ;
			var pd = parseInt(stl.paddingLeft) ;

			var multiply =1;
			var multiply2 =1;
			
			if(fontsize > 26){
				multiply = 5;
			}else
			if(fontsize > 22){
				multiply = 3;
			}else
			if(fontsize >= 16){
				multiply = 2;
			}else
			if(fontsize > 14){
				multiply = 2;
			}else
			if(fontsize > 12){
				multiply = 1;
			}
			if(fontsize - multiply < 10){
				e.style.fontSize="10px";
			}else
			e.style.fontSize=(fontsize- multiply) +"px";
			

			if(pd > 30){
				multiply2 = 20;
			}else
			if(pd > 20){
				multiply2 = 16;
			}else
			if(pd > 10){
				multiply2 = 7;
			}else
			if(pd > 5){
				multiply2 = 3;
			}

			if(pd>0){
				if(pd - multiply2 < 0){
					e.style.paddingLeft="0px";
					e.style.paddingRight="0px";
				}else{
					e.style.paddingRight=(pd - multiply2) +"px";
					e.style.paddingLeft=(pd - multiply2) +"px";
				}	
			}
			if(checkOverflow(e)){
				if(fontsize - multiply*2 < 10){
					e.style.fontSize="10px";
					e.style.textOverflow = 'ellipsis';
				}else
				e.style.fontSize = (fontsize -  multiply*2) + "px";
				//e.clientHeight;
				if(checkOverflow(e)){
					if(fontsize - multiply*3< 10){
						e.style.fontSize="10px";
						e.style.textOverflow = 'ellipsis';
					}else
					e.style.fontSize = (fontsize -  multiply*3) + "px";
					//e.clientHeight;
					if(checkOverflow(e)){
						if(fontsize - multiply*5< 10){
							e.style.fontSize="10px";
							e.style.textOverflow = 'ellipsis';
						}else
						e.style.fontSize = (fontsize -  multiply*5) + "px";
					}
				}
			}
		}
	});
}

var isNovelTranslating = false;
var pendingNovelRetranslate = false;
var realtimeTranslateLock = false;
var chineseRegex = /[\u3400-\u9FBF]/;
function recurTraver(node,arr,tarr){
	if(!node)return;
	if(node.nodeType === 1 && isStandardIgnoredElement(node)) return;
	for(var i=0;i<node.childNodes.length;i++){
		var child = node.childNodes[i];
		if(child.nodeType == 3){
			if(chineseRegex.test(child.textContent)){
				arr.push( child );
				tarr.push( child.textContent );
			}
		}else if(child.nodeType == 1){
			if(!isStandardIgnoredElement(child))
			recurTraver(child,arr,tarr);
		}
	}
	if(node.shadowRoot && !isIgnore(node)){
		monitorShadowRootMutation(node.shadowRoot);
		recurTraver(node.shadowRoot, arr, tarr);
	}
}
function translatePlaceholder(arr,tarr){
	var listNode = q("input[type=\"submit\"], [placeholder], [title]");
	for(var i=0;i<listNode.length;i++){
		var el = listNode[i];
		if(isIgnore(el) || (el.closest && el.closest("#stv-floating-widget, #manga-reader-overlay"))) continue;
		var flag=false;
		var nodeid=0;
		if(el.type=="submit" && el.value.match(/[\u3400-\u9FBF]/)){
			if(!flag){
				flag=true;
				arr.push(el);
				nodeid=arr.length-1;
			}
			tarr.push(nodeid+"<obj>btnval<obj>"+el.value);
		}
		if(el.placeholder && el.placeholder.match(/[\u3400-\u9FBF]/)){
			if(!flag){
				flag=true;
				arr.push(el);
				nodeid=arr.length-1;
			}
			tarr.push(nodeid+"<obj>plchd<obj>"+el.placeholder);
		}
		if(el.title && el.title.match(/[\u3400-\u9FBF]/)){
			if(!flag){
				flag=true;
				arr.push(el);
				nodeid=arr.length-1;
			}
			tarr.push(nodeid+"<obj>title<obj>"+el.title);
		}
	}
}
var isChinese = document.title.match(/[\u3400-\u9FBF]/);
var translateDelay = 120;
var deferDelay = 200;
var enableRemoveOverflow=true;
function poporgn(){
	var t = "";
	for(var i=0;i<this.childNodes.length;i++){
		if(this.childNodes[i].nodeType==3){
			t+=this.childNodes[i].orgn||"";
		}
	}
	this.setAttribute("title", t);
}
async function isJK(text){
	var pm = await new Promise(function(rs,rj){
		chrome.i18n.detectLanguage(text,rs);
	});
	return pm && pm.languages && pm.languages[0] && pm.languages[0].language == "ja";
}

async function isJapaneseSample(text) {
	if (!text || typeof text !== "string") return false;
	var kanaMatches = text.match(/[\u3040-\u30FF]/g);
	var kanaCount = kanaMatches ? kanaMatches.length : 0;
	if (kanaCount === 0) return false;
	var cjkMatches = text.match(/[\u3400-\u9FBF]/g);
	var cjkCount = cjkMatches ? cjkMatches.length : 0;
	if (kanaCount >= 5 && (kanaCount / (kanaCount + cjkCount)) >= 0.15) {
		return true;
	}
	try {
		return await isJK(text.slice(0, 1500));
	} catch (e) {
		return false;
	}
}

function recordTranslatedTextNode(node, originalText, translatedText) {
	if (node.__stvOriginal === undefined) {
		node.__stvOriginal = originalText;
	}
	node.orgn = node.__stvOriginal;
	node.__stvTranslated = translatedText;
	trackedTextNodes.add(node);
}

function recordTranslatedAttr(el, attrName, originalValue, translatedValue) {
	if (!el.__stvOrigAttrs) el.__stvOrigAttrs = {};
	if (!el.__stvTransAttrs) el.__stvTransAttrs = {};
	if (el.__stvOrigAttrs[attrName] === undefined) {
		el.__stvOrigAttrs[attrName] = originalValue;
	}
	el.__stvTransAttrs[attrName] = translatedValue;
	trackedAttrElements.add(el);
}

function pruneDisconnectedTrackedNodes() {
	trackedTextNodes.forEach(function(node) {
		if (!node || !node.isConnected) {
			trackedTextNodes.delete(node);
		}
	});
	trackedAttrElements.forEach(function(el) {
		if (!el || !el.isConnected) {
			trackedAttrElements.delete(el);
		}
	});
}

function restoreOriginal() {
	pruneDisconnectedTrackedNodes();
	isUserRestoredOriginal = true;
	isApplyingOwnDomChanges = true;
	try {
		trackedTextNodes.forEach(function(node) {
			if (node && node.isConnected && typeof node.__stvOriginal === "string") {
				if (node.textContent !== node.__stvOriginal) {
					node.textContent = node.__stvOriginal;
				}
			}
		});
		trackedAttrElements.forEach(function(el) {
			if (!el || !el.isConnected || !el.__stvOrigAttrs) return;
			if (el.__stvOrigAttrs.title !== undefined) el.title = el.__stvOrigAttrs.title;
			if (el.__stvOrigAttrs.placeholder !== undefined) el.placeholder = el.__stvOrigAttrs.placeholder;
			if (el.__stvOrigAttrs.value !== undefined) el.value = el.__stvOrigAttrs.value;
		});
		var novelCss = document.getElementById("stv-novel-css");
		if (novelCss) {
			novelCss.disabled = true;
		}
	} finally {
		isApplyingOwnDomChanges = false;
	}
	pageTranslationState = "original";
	updateFloatingWidgetUI();
}

function reapplyOrTranslate() {
	isUserRestoredOriginal = false;
	var hadCached = false;
	isApplyingOwnDomChanges = true;
	try {
		trackedTextNodes.forEach(function(node) {
			if (node && node.isConnected && typeof node.__stvTranslated === "string") {
				if (node.textContent === node.__stvOriginal) {
					node.textContent = node.__stvTranslated;
				}
				hadCached = true;
			}
		});
		trackedAttrElements.forEach(function(el) {
			if (!el || !el.isConnected || !el.__stvTransAttrs) return;
			if (el.__stvTransAttrs.title !== undefined) el.title = el.__stvTransAttrs.title;
			if (el.__stvTransAttrs.placeholder !== undefined) el.placeholder = el.__stvTransAttrs.placeholder;
			if (el.__stvTransAttrs.value !== undefined) el.value = el.__stvTransAttrs.value;
			hadCached = true;
		});
		var novelCss = document.getElementById("stv-novel-css");
		if (novelCss && (effectiveProfileCache || getEffectiveProfileSync()) === "novel") {
			novelCss.disabled = false;
		}
	} finally {
		isApplyingOwnDomChanges = false;
	}
	if (hadCached) {
		pageTranslationState = "translated";
		updateFloatingWidgetUI();
	}
	realtimeTranslate(true, true);
}

// ---------- Standard Profile (ZH -> VI) Block-Aware Pipeline ----------
var STANDARD_IGNORED_TAGS = new Set([
	"SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "KBD", "SAMP", "VAR",
	"SVG", "TEXTAREA", "SELECT", "OPTION", "CANVAS", "IFRAME", "AUDIO", "VIDEO", "MATH"
]);

var STANDARD_BLOCK_TAGS = new Set([
	"ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "CAPTION", "DD", "DETAILS",
	"DIALOG", "DIV", "DT", "FIGCAPTION", "FIGURE", "FOOTER", "FORM",
	"H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "HGROUP",
	"LI", "MAIN", "NAV", "OL", "P", "SECTION", "SUMMARY",
	"TABLE", "TBODY", "TD", "TFOOT", "TH", "THEAD", "TR", "UL",
	"BUTTON", "TITLE"
]);

function isStandardIgnoredElement(el) {
	if (!el || el.nodeType !== 1) return false;
	if (isIgnore(el)) return true;
	if (STANDARD_IGNORED_TAGS.has(el.tagName)) return true;
	if (el.isContentEditable) return true;
	var trAttr = el.getAttribute("translate");
	if (trAttr && trAttr.toLowerCase() === "no") return true;
	if (el.classList && el.classList.contains("notranslate")) return true;
	return false;
}

function hasChildBlockElements(el, memo) {
	if (memo && memo.has(el)) return memo.get(el);
	var result = false;
	for (var i = 0; i < el.children.length; i++) {
		var child = el.children[i];
		if (STANDARD_BLOCK_TAGS.has(child.tagName) || hasChildBlockElements(child, memo)) {
			result = true;
			break;
		}
	}
	if (memo) memo.set(el, result);
	return result;
}

function collectNodesFromInlineSubtree(node, entries) {
	if (!node) return;
	if (node.nodeType === 3) {
		if (node.textContent && node.textContent.trim().length > 0) {
			entries.push({ type: "text", node: node, text: node.textContent });
		}
		return;
	}
	if (node.nodeType === 1) {
		if (isStandardIgnoredElement(node)) {
			entries.push({ type: "opaque" });
			return;
		}
		if (node.shadowRoot && !isIgnore(node)) {
			monitorShadowRootMutation(node.shadowRoot);
			collectNodesFromInlineSubtree(node.shadowRoot, entries);
		}
		for (var i = 0; i < node.childNodes.length; i++) {
			collectNodesFromInlineSubtree(node.childNodes[i], entries);
		}
	}
}

function buildStandardUnitFromEntries(entries, anchorEl) {
	var textNodes = [];
	var hasChinese = false;
	for (var i = 0; i < entries.length; i++) {
		if (entries[i].type === "text") {
			var tn = entries[i].node;
			if (chineseRegex.test(tn.textContent)) {
				// Skip if already translated and matches cached translation
				if (!(tn.__stvTranslated !== undefined && tn.textContent === tn.__stvTranslated)) {
					hasChinese = true;
				}
			}
			textNodes.push(tn);
		}
	}
	if (!hasChinese || textNodes.length === 0) return null;

	var serialized = "";
	if (textNodes.length === 1 && entries.every(function(e){ return e.type === "text"; })) {
		serialized = textNodes[0].textContent;
	} else {
		var textIdx = 0;
		var opaqueIdx = 0;
		var parts = [];
		for (var j = 0; j < entries.length; j++) {
			if (entries[j].type === "text") {
				parts.push("[" + textIdx + "]" + entries[j].text + "[/" + textIdx + "]");
				textIdx++;
			} else {
				parts.push(" [C" + opaqueIdx + "] ");
				opaqueIdx++;
			}
		}
		serialized = parts.join("");
	}

	var top = 999999;
	if (anchorEl && typeof anchorEl.getBoundingClientRect === "function") {
		try {
			top = anchorEl.getBoundingClientRect().top;
		} catch (e) {}
	}
	return {
		anchorEl: anchorEl,
		textNodes: textNodes,
		serialized: serialized,
		useMarkers: !(textNodes.length === 1 && entries.every(function(e){ return e.type === "text"; })),
		top: top
	};
}

function collectStandardUnits(root, units, blockMemo) {
	if (!root) return;
	if (root.nodeType === 1 && isStandardIgnoredElement(root)) return;

	if (root.shadowRoot && !isIgnore(root)) {
		monitorShadowRootMutation(root.shadowRoot);
		collectStandardUnits(root.shadowRoot, units, blockMemo);
	}

	if (root.nodeType === 1 && !hasChildBlockElements(root, blockMemo)) {
		var leafEntries = [];
		collectNodesFromInlineSubtree(root, leafEntries);
		var leafUnit = buildStandardUnitFromEntries(leafEntries, root);
		if (leafUnit) units.push(leafUnit);
		return;
	}

	var pendingInlineEntries = [];
	function flushPending() {
		if (pendingInlineEntries.length === 0) return;
		var u = buildStandardUnitFromEntries(pendingInlineEntries, root.nodeType === 1 ? root : null);
		if (u) units.push(u);
		pendingInlineEntries = [];
	}

	for (var i = 0; i < root.childNodes.length; i++) {
		var child = root.childNodes[i];
		if (child.nodeType === 3) {
			if (child.textContent && child.textContent.trim().length > 0) {
				pendingInlineEntries.push({ type: "text", node: child, text: child.textContent });
			}
		} else if (child.nodeType === 1) {
			if (isStandardIgnoredElement(child)) {
				pendingInlineEntries.push({ type: "opaque" });
			} else if (STANDARD_BLOCK_TAGS.has(child.tagName) || hasChildBlockElements(child, blockMemo)) {
				flushPending();
				collectStandardUnits(child, units, blockMemo);
			} else {
				collectNodesFromInlineSubtree(child, pendingInlineEntries);
			}
		}
	}
	flushPending();
}

function applyTranslatedStandardUnit(unit, translatedStr) {
	if (!translatedStr || !unit || !unit.textNodes.length) return;
	var textNodes = unit.textNodes;

	if (!unit.useMarkers || textNodes.length === 1) {
		var cleanSingle = translatedStr.replace(/\[C\d+\]/g, "").replace(/\[\/?\d+\]/g, "");
		var node = textNodes[0];
		var orig = node.__stvOriginal !== undefined ? node.__stvOriginal : node.textContent;
		var leadMatch = orig.match(/^\s*/);
		var trailMatch = orig.match(/\s*$/);
		var finalSingle = (leadMatch ? leadMatch[0] : "") + cleanSingle.trim() + (trailMatch ? trailMatch[0] : "");
		node.textContent = finalSingle;
		recordTranslatedTextNode(node, orig, finalSingle);
		return;
	}

	var matchedInfos = new Array(textNodes.length);
	var allMatched = true;
	for (var k = 0; k < textNodes.length; k++) {
		var markerRegex = new RegExp("\\[" + k + "\\]([\\s\\S]*?)\\[\\/" + k + "\\]");
		var match = markerRegex.exec(translatedStr);
		if (match) {
			matchedInfos[k] = {
				start: match.index,
				end: match.index + match[0].length,
				inner: match[1]
			};
		} else {
			allMatched = false;
			break;
		}
	}

	if (allMatched) {
		var finalPieces = new Array(textNodes.length);
		var origTexts = new Array(textNodes.length);
		for (var i = 0; i < textNodes.length; i++) {
			var origText = textNodes[i].__stvOriginal !== undefined ? textNodes[i].__stvOriginal : textNodes[i].textContent;
			origTexts[i] = origText;
			var lead = origText.match(/^\s*/);
			var trail = origText.match(/\s*$/);
			var pieceTrim = matchedInfos[i].inner.trim();
			finalPieces[i] = pieceTrim ? ((lead ? lead[0] : "") + pieceTrim + (trail ? trail[0] : "")) : origText;
		}
		for (var gIdx = 1; gIdx < textNodes.length; gIdx++) {
			var prevFinal = finalPieces[gIdx - 1];
			var currFinal = finalPieces[gIdx];
			if (!prevFinal || !currFinal) continue;
			if (/\s$/.test(prevFinal) || /^\s/.test(currFinal)) continue;
			if (/^[.,;:!?)\]}%]/.test(currFinal)) continue;
			var gapText = translatedStr.slice(matchedInfos[gIdx - 1].end, matchedInfos[gIdx].start);
			var hasBoundarySpace = /\s$/.test(matchedInfos[gIdx - 1].inner) || /^\s/.test(matchedInfos[gIdx].inner) || /\s/.test(gapText);
			if (hasBoundarySpace) {
				if (textNodes[gIdx - 1].parentElement === unit.anchorEl) {
					finalPieces[gIdx - 1] = prevFinal + " ";
				} else {
					finalPieces[gIdx] = " " + currFinal;
				}
			}
		}
		for (var p = 0; p < textNodes.length; p++) {
			textNodes[p].textContent = finalPieces[p];
			recordTranslatedTextNode(textNodes[p], origTexts[p], finalPieces[p]);
		}
		return;
	}

	// Fallback: translator altered markers — place full sentence cleanly in the longest text node
	var cleanedFallback = translatedStr
		.replace(/\[C\d+\]/g, " ")
		.replace(/\[\/?\d+\]/g, "")
		.replace(/\s{2,}/g, " ")
		.trim();
	var targetIdx = 0;
	var maxLen = -1;
	for (var m = 0; m < textNodes.length; m++) {
		if (textNodes[m].textContent.trim().length > maxLen) {
			maxLen = textNodes[m].textContent.trim().length;
			targetIdx = m;
		}
	}
	for (var n = 0; n < textNodes.length; n++) {
		var tNode = textNodes[n];
		var origT = tNode.__stvOriginal !== undefined ? tNode.__stvOriginal : tNode.textContent;
		var nextVal = (n === targetIdx) ? (" " + cleanedFallback + " ").replace(/^\s+/, origT.match(/^\s*/)[0]).replace(/\s+$/, origT.match(/\s*$/)[0]) : "";
		tNode.textContent = nextVal;
		recordTranslatedTextNode(tNode, origT, nextVal);
	}
}

function sendStandardBatch(texts) {
	return new Promise(function(resolve, reject) {
		chrome.runtime.sendMessage({ type: "translateStandardBatch", texts: texts }, function(resp) {
			if (chrome.runtime.lastError) {
				reject(new Error(chrome.runtime.lastError.message));
				return;
			}
			if (!resp || !resp.ok) {
				reject(new Error((resp && resp.error) || "Standard translation failed"));
				return;
			}
			resolve(resp.translations || []);
		});
	});
}

function sendNovelTranslate(content) {
	return new Promise(function(resolve, reject) {
		chrome.runtime.sendMessage({
			type: "translateNovelText",
			server: setting.stvserver,
			content: content
		}, function(resp) {
			if (chrome.runtime.lastError) {
				reject(new Error(chrome.runtime.lastError.message));
				return;
			}
			if (!resp || !resp.ok) {
				reject(new Error((resp && resp.error) || "Novel translation failed"));
				return;
			}
			resolve(resp.text || "");
		});
	});
}

function invokeStandardObserver() {
	if (standardObserverAttached || !setting.enablescript || !document.body) return;
	standardObserverAttached = true;
	var mutationLock = false;
	var deferredCheck = false;
	var observer = new MutationObserver(function(mutations) {
		if (isApplyingOwnDomChanges || isUserRestoredOriginal) return;
		var hasExternalMutation = false;
		for (var i = 0; i < mutations.length; i++) {
			var target = mutations[i].target;
			if (target && target.nodeType === 1 && (isIgnore(target) || (target.closest && target.closest("#stv-floating-widget, #manga-reader-overlay")))) {
				continue;
			}
			hasExternalMutation = true;
			break;
		}
		if (!hasExternalMutation) return;

		if (mutationLock) {
			deferredCheck = true;
			return;
		}
		mutationLock = true;
		setTimeout(function() {
			mutationLock = false;
			if (deferredCheck && !isUserRestoredOriginal) {
				deferredCheck = false;
				realtimeTranslate(false, false);
			}
		}, deferDelay);
		realtimeTranslate(false, false);
	});
	observer.observe(document.body, { childList: true, subtree: true, characterData: true });
}

async function processStandardChunk(chunkUnits) {
	if (!chunkUnits || chunkUnits.length === 0 || isUserRestoredOriginal) return;
	try {
		var protectedList = chunkUnits.map(function(u) {
			return protectNamesForStandard(u.serialized);
		});
		var translations = await sendStandardBatch(protectedList.map(function(p) { return p.text; }));
		if (isUserRestoredOriginal) return;
		isApplyingOwnDomChanges = true;
		try {
			for (var j = 0; j < chunkUnits.length; j++) {
				if (typeof translations[j] === "string" && translations[j].length > 0) {
					var restored = restoreNamesForStandard(translations[j], protectedList[j].replacements);
					applyTranslatedStandardUnit(chunkUnits[j], restored);
				}
			}
		} finally {
			isApplyingOwnDomChanges = false;
		}
	} catch (err) {
		console.warn("[STV Standard Translate] Chunk error:", err);
	}
}

async function realtimeTranslateStandard(manualTrigger) {
	if (isStandardTranslating) {
		pendingStandardRetranslate = true;
		return;
	}
	isStandardTranslating = true;

	try {
		pruneDisconnectedTrackedNodes();
		var blockMemo = new WeakMap();
		var units = [];
		var titleEl = q("title")[0];
		if (titleEl) {
			collectStandardUnits(titleEl, units, blockMemo);
		}
		if (document.body) {
			collectStandardUnits(document.body, units, blockMemo);
		}

		var attrItems = [];
		var attrNodes = q("input[type=\"submit\"], [placeholder], [title]");
		for (var i = 0; i < attrNodes.length; i++) {
			var el = attrNodes[i];
			if (isIgnore(el) || (el.closest && el.closest("#stv-floating-widget, #manga-reader-overlay"))) continue;
			if (el.type === "submit" && el.value && chineseRegex.test(el.value)) {
				if (!el.__stvTransAttrs || el.value !== el.__stvTransAttrs.value) {
					attrItems.push({ el: el, attr: "value", text: el.value });
				}
			}
			if (el.placeholder && chineseRegex.test(el.placeholder)) {
				if (!el.__stvTransAttrs || el.placeholder !== el.__stvTransAttrs.placeholder) {
					attrItems.push({ el: el, attr: "placeholder", text: el.placeholder });
				}
			}
			if (el.title && chineseRegex.test(el.title)) {
				if (!el.__stvTransAttrs || el.title !== el.__stvTransAttrs.title) {
					attrItems.push({ el: el, attr: "title", text: el.title });
				}
			}
		}

		if (units.length === 0 && attrItems.length === 0) {
			if (trackedTextNodes.size > 0 || trackedAttrElements.size > 0) {
				pageTranslationState = "translated";
			} else {
				pageTranslationState = "idle";
			}
			updateFloatingWidgetUI();
			invokeStandardObserver();
			return;
		}

		if (!manualTrigger && units.length > 0 && trackedTextNodes.size === 0) {
			var sampleParts = [];
			var sampleLen = 0;
			for (var sIdx = 0; sIdx < units.length && sampleLen < 1500; sIdx++) {
				sampleParts.push(units[sIdx].serialized);
				sampleLen += units[sIdx].serialized.length;
			}
			if (await isJapaneseSample(sampleParts.join("\n"))) {
				pageTranslationState = "idle";
				updateFloatingWidgetUI();
				return;
			}
		}

		// Prioritize units in or near the viewport first
		var vh = window.innerHeight || 800;
		units.sort(function(a, b) {
			var aInView = a.top >= -200 && a.top <= vh + 400 ? 0 : 1;
			var bInView = b.top >= -200 && b.top <= vh + 400 ? 0 : 1;
			if (aInView !== bInView) return aInView - bInView;
			return a.top - b.top;
		});

		pageTranslationState = "translating";
		updateFloatingWidgetUI();

		try {
			// Build chunks upfront (~2200 chars each)
			var CHUNK_CHARS = 2200;
			var CHUNK_COUNT = 25;
			var chunks = [];
			var idx = 0;
			while (idx < units.length) {
				var chunkUnits = [];
				var charSum = 0;
				while (idx < units.length && chunkUnits.length < CHUNK_COUNT) {
					var len = units[idx].serialized.length;
					if (chunkUnits.length > 0 && charSum + len > CHUNK_CHARS) break;
					chunkUnits.push(units[idx]);
					charSum += len;
					idx++;
				}
				chunks.push(chunkUnits);
			}

			// Render first viewport chunk immediately
			if (chunks.length > 0 && !isUserRestoredOriginal) {
				await processStandardChunk(chunks[0]);
			}

			// Translate remaining chunks concurrently (2 workers)
			if (chunks.length > 1 && !isUserRestoredOriginal) {
				var nextChunkIdx = 1;
				var workerCount = Math.min(2, chunks.length - 1);
				var workers = [];
				for (var w = 0; w < workerCount; w++) {
					workers.push((async function() {
						while (nextChunkIdx < chunks.length && !isUserRestoredOriginal) {
							var cIdx = nextChunkIdx++;
							await processStandardChunk(chunks[cIdx]);
						}
					})());
				}
				await Promise.all(workers);
			}

			if (!isUserRestoredOriginal && attrItems.length > 0) {
				try {
					var protectedAttrs = attrItems.map(function(a) { return protectNamesForStandard(a.text); });
					var attrTranslations = await sendStandardBatch(protectedAttrs.map(function(p) { return p.text; }));
					if (!isUserRestoredOriginal) {
						isApplyingOwnDomChanges = true;
						try {
							for (var k = 0; k < attrItems.length; k++) {
								var item = attrItems[k];
								var rawTranslatedAttr = attrTranslations[k];
								if (typeof rawTranslatedAttr !== "string" || !rawTranslatedAttr) continue;
								var translatedAttr = restoreNamesForStandard(rawTranslatedAttr, protectedAttrs[k].replacements);
								var origVal = (item.el.__stvOrigAttrs && item.el.__stvOrigAttrs[item.attr] !== undefined)
									? item.el.__stvOrigAttrs[item.attr]
									: item.el[item.attr];
								item.el[item.attr] = translatedAttr;
								recordTranslatedAttr(item.el, item.attr, origVal, translatedAttr);
							}
						} finally {
							isApplyingOwnDomChanges = false;
						}
					}
				} catch (attrErr) {
					console.warn("[STV Standard Translate] Attribute error:", attrErr);
				}
			}

			if (!isUserRestoredOriginal) {
				pageTranslationState = (trackedTextNodes.size > 0 || trackedAttrElements.size > 0) ? "translated" : "idle";
				invokeStandardObserver();
			}
		} catch (err) {
			console.warn("[STV Standard Translate] Error:", err);
			pageTranslationState = (trackedTextNodes.size > 0 || trackedAttrElements.size > 0) ? "translated" : "idle";
		}
		updateFloatingWidgetUI();
	} finally {
		isStandardTranslating = false;
		if (pendingStandardRetranslate && !isUserRestoredOriginal) {
			pendingStandardRetranslate = false;
			setTimeout(function() {
				if (!isUserRestoredOriginal) {
					realtimeTranslateStandard(false);
				}
			}, 0);
		} else {
			pendingStandardRetranslate = false;
		}
	}
}

async function realtimeTranslateNovel(defered, manualTrigger) {
	if (isNovelTranslating) {
		pendingNovelRetranslate = true;
		return;
	}
	isNovelTranslating = true;

	try {
		pruneDisconnectedTrackedNodes();
		var totranslist = [];
		var transtext = [];
		var currnode = document.body;
		recurTraver(q("title")[0], totranslist, transtext);
		recurTraver(currnode, totranslist, transtext);

		if (totranslist.length > 0) {
			var transtext2 = transtext.join("=|==|=");
			if (!manualTrigger && !defered) {
				var isjk = await isJK(transtext2.slice(0, 1500));
				if (isjk) {
					setTimeout(function() {
						if (!isUserRestoredOriginal) {
							realtimeTranslate(true);
						}
					}, 2000);
					return;
				}
			}
			if (!isChinese) {
				var newlen = transtext2.replace(/[\u3400-\u9FBF]+/g, "").length;
				if (transtext2.length - newlen > 200) {
					isChinese = true;
				}
			}

			pageTranslationState = "translating";
			updateFloatingWidgetUI();

			var NOVEL_CHUNK_CHARS = 12000;
			var NOVEL_CHUNK_NODES = 150;
			var idx = 0;
			var anyChunkSucceeded = false;

			while (idx < totranslist.length && !isUserRestoredOriginal) {
				var chunkNodes = [];
				var chunkTexts = [];
				var charSum = 0;
				while (idx < totranslist.length && chunkNodes.length < NOVEL_CHUNK_NODES) {
					var len = transtext[idx].length;
					if (chunkNodes.length > 0 && charSum + len > NOVEL_CHUNK_CHARS) break;
					chunkNodes.push(totranslist[idx]);
					chunkTexts.push(transtext[idx]);
					charSum += len + 6;
					idx++;
				}

				try {
					var joinedChunk = chunkTexts.join("=|==|=");
					var responseText = await sendNovelTranslate(replaceName(joinedChunk));
					if (isUserRestoredOriginal) break;
					var translateds = responseText.split("=|==|=");
					isApplyingOwnDomChanges = true;
					try {
						for (var i = 0; i < chunkNodes.length; i++) {
							if (translateds[i] !== undefined) {
								chunkNodes[i].textContent = translateds[i];
								recordTranslatedTextNode(chunkNodes[i], chunkTexts[i], translateds[i]);
							} else {
								chunkNodes[i].orgn = chunkTexts[i];
							}
							if (chunkNodes[i].parentElement && !chunkNodes[i].parentElement.popable) {
								chunkNodes[i].parentElement.addEventListener("mouseenter", poporgn);
								chunkNodes[i].parentElement.popable = true;
							}
						}
					} finally {
						isApplyingOwnDomChanges = false;
					}
					anyChunkSucceeded = true;
				} catch (err) {
					console.warn("[STV Novel Translate] Chunk error:", err);
				}
			}

			if (!isUserRestoredOriginal) {
				if (anyChunkSucceeded) {
					if (isChinese && enableRemoveOverflow) {
						removeOverflow();
					}
					invokeOnChinesePage();
				}
				pageTranslationState = (trackedTextNodes.size > 0 || trackedAttrElements.size > 0) ? "translated" : "idle";
				updateFloatingWidgetUI();
			}
		}

		if (!isUserRestoredOriginal) {
			var totranslist2 = [];
			var transtext3 = [];
			translatePlaceholder(totranslist2, transtext3);
			if (totranslist2.length > 0) {
				try {
					var transtext4 = transtext3.join("=|==|=");
					var attrResp = await sendNovelTranslate(replaceName(transtext4));
					if (!isUserRestoredOriginal) {
						var translatedAttrs = attrResp.split("=|==|=");
						isApplyingOwnDomChanges = true;
						try {
							for (var a = 0; a < translatedAttrs.length; a++) {
								var obj = translatedAttrs[a].split("<obj>");
								var targetEl = totranslist2[obj[0]];
								if (!targetEl) continue;
								if (obj[1] == "title") {
									recordTranslatedAttr(targetEl, "title", targetEl.title, obj[2]);
									targetEl.title = obj[2];
								} else if (obj[1] == "btnval") {
									recordTranslatedAttr(targetEl, "value", targetEl.value, obj[2]);
									targetEl.value = obj[2];
								} else if (obj[1] == "plchd") {
									recordTranslatedAttr(targetEl, "placeholder", targetEl.placeholder, obj[2]);
									targetEl.placeholder = obj[2];
								}
							}
						} finally {
							isApplyingOwnDomChanges = false;
						}
					}
				} catch (attrErr) {}
			}
		}
	} finally {
		isNovelTranslating = false;
		if (pendingNovelRetranslate && !isUserRestoredOriginal) {
			pendingNovelRetranslate = false;
			setTimeout(function() {
				if (!isUserRestoredOriginal) {
					realtimeTranslateNovel(true, false);
				}
			}, 0);
		} else {
			pendingNovelRetranslate = false;
		}
	}
}

async function realtimeTranslate(defered,btn){
	var manualTrigger = Boolean(btn);
	if (!manualTrigger) {
		if (realtimeTranslateLock || !setting.enable || isUserRestoredOriginal) {
			return;
		}
	} else {
		isUserRestoredOriginal = false;
	}
	realtimeTranslateLock = true;
	setTimeout(function(){
		realtimeTranslateLock = false;
	}, translateDelay);

	var profile = await resolveEffectiveProfile();
	updateFloatingWidgetUI();
	if (profile === "standard") {
		await realtimeTranslateStandard(manualTrigger);
		return;
	}

	await realtimeTranslateNovel(defered, manualTrigger);
}


function monitorShadowRootMutation(shadowRoot) {
	if(shadowRoot.attachedMutationObserver){
		return;
	}
	if(setting.enablescript && (effectiveProfileCache === "standard" || isChinese)){
		var MutationLock = false;
		var DeferedCheck = false;
		const observer = new MutationObserver(function(mutationsList) {
			if(isApplyingOwnDomChanges || isUserRestoredOriginal){
				return;
			}
			if(MutationLock){
				if(!DeferedCheck){
					DeferedCheck=true;
				}
				return;
			}
			MutationLock = true;
			setTimeout(function() {
				MutationLock = false;
				if(DeferedCheck && !isUserRestoredOriginal){
					DeferedCheck=false;
					realtimeTranslate();
				}
			}, deferDelay);
			realtimeTranslate();
		});
		observer.observe(shadowRoot, { childList: true, subtree: true, characterData: true } );
		shadowRoot.attachedMutationObserver = true;
	}
}

function invokeOnChinesePage(){
	if(setting.enablescript && document.body){
		var MutationLock = false;
		var DeferedCheck = false;
		const observer = new MutationObserver(function(mutationsList){
			if(isApplyingOwnDomChanges || isUserRestoredOriginal){
				return;
			}
			if(MutationLock){
				if(!DeferedCheck){
					DeferedCheck=true;
				}
				return;
			}
			MutationLock = true;
			setTimeout(function(){
				MutationLock = false;
				if(DeferedCheck && !isUserRestoredOriginal){
					DeferedCheck=false;
					realtimeTranslate();
				}
			}, deferDelay);
			realtimeTranslate();
		});
		observer.observe(document.body, { childList: true, subtree: true, characterData: true } );
	}
	if(isChinese && !document.getElementById("stv-novel-css")){
		var css = document.createElement("style");
		css.id = "stv-novel-css";
		if(setting.strictarial){
			css.textContent=":not(i){font-family: arial !important;word-break:break-word;text-overflow:ellipsis;}";
		} else {
			css.textContent=":not(i){font-family: arial;word-break:break-word;text-overflow:ellipsis;}";
		}
		document.head.appendChild(css);
	}

	window.invokeOnChinesePage=function() {}
}
function startScript(){
	if(!setting.enable){
		return;
	}
	setTimeout(realtimeTranslate, 500);
}

function formatNameCase(str, mode) {
	var clean = (str || "").trim().replace(/\s+/g, " ");
	if (!clean) return "";
	var words = clean.split(" ");
	function capWord(w) {
		if (!w) return "";
		return w.charAt(0).toLocaleUpperCase("vi-VN") + w.slice(1).toLocaleLowerCase("vi-VN");
	}
	function lowWord(w) {
		return w.toLocaleLowerCase("vi-VN");
	}
	if (mode === "lower") {
		return words.map(lowWord).join(" ");
	}
	if (mode === "first") {
		return words.map(function(w, i) { return i === 0 ? capWord(w) : lowWord(w); }).join(" ");
	}
	if (mode === "first2") {
		return words.map(function(w, i) { return i < 2 ? capWord(w) : lowWord(w); }).join(" ");
	}
	if (mode === "lowerLast") {
		if (words.length <= 1) return words.map(capWord).join(" ");
		return words.map(function(w, i) { return i === words.length - 1 ? lowWord(w) : capWord(w); }).join(" ");
	}
	return words.map(capWord).join(" ");
}

function retranslateAffectedByName(src) {
	activeNameRules = null;
	rebuildNameRules();
	if (!src) return;
	isUserRestoredOriginal = false;
	isApplyingOwnDomChanges = true;
	try {
		trackedTextNodes.forEach(function(node) {
			if (!node || !node.isConnected || typeof node.__stvOriginal !== "string") return;
			if (node.__stvOriginal.indexOf(src) !== -1) {
				node.textContent = node.__stvOriginal;
				delete node.__stvTranslated;
			}
		});
		trackedAttrElements.forEach(function(el) {
			if (!el || !el.isConnected || !el.__stvOrigAttrs) return;
			["title", "placeholder", "value"].forEach(function(attr) {
				var origVal = el.__stvOrigAttrs[attr];
				if (typeof origVal === "string" && origVal.indexOf(src) !== -1) {
					el[attr] = origVal;
					if (el.__stvTransAttrs) {
						delete el.__stvTransAttrs[attr];
					}
				}
			});
		});
	} finally {
		isApplyingOwnDomChanges = false;
	}
	realtimeTranslate(true, true);
}

function upsertNameInStorage(scopeMode, src, dst) {
	return new Promise(function(resolve, reject) {
		var useScoped = scopeMode === "scoped" && Boolean(currentNameScopeKey);
		chrome.storage.local.get(["namedata", "scopedNamedata"], function(res) {
			if (chrome.runtime.lastError) {
				reject(new Error(chrome.runtime.lastError.message));
				return;
			}
			var currentRaw = "";
			var nextScopedMap = (res && res.scopedNamedata && typeof res.scopedNamedata === "object") ? Object.assign({}, res.scopedNamedata) : Object.assign({}, scopedNamedataMap);
			if (useScoped) {
				currentRaw = typeof nextScopedMap[currentNameScopeKey] === "string" ? nextScopedMap[currentNameScopeKey] : "";
			} else {
				currentRaw = typeof res.namedata === "string" ? res.namedata : namedata;
			}

			var lines = currentRaw ? currentRaw.split(/\r?\n/) : [];
			var updated = false;
			for (var i = 0; i < lines.length; i++) {
				var trimmed = lines[i].trim();
				if (!trimmed || trimmed.charAt(0) === "#" || trimmed.indexOf("//") === 0) continue;
				var normalized = trimmed.charAt(0) === "$" ? trimmed.slice(1).trim() : trimmed;
				var eqIdx = normalized.indexOf("=");
				if (eqIdx > 0 && normalized.slice(0, eqIdx).trim() === src) {
					lines[i] = src + "=" + dst;
					updated = true;
					break;
				}
			}
			if (!updated) {
				while (lines.length > 0 && !lines[lines.length - 1].trim()) {
					lines.pop();
				}
				lines.push(src + "=" + dst);
			}
			var nextRaw = lines.join("\n");

			var payload = {};
			if (useScoped) {
				nextScopedMap[currentNameScopeKey] = nextRaw;
				payload.scopedNamedata = nextScopedMap;
			} else {
				payload.namedata = nextRaw;
			}

			chrome.storage.local.set(payload, function() {
				if (chrome.runtime.lastError) {
					reject(new Error(chrome.runtime.lastError.message));
					return;
				}
				if (useScoped) {
					scopedNamedataMap = nextScopedMap;
				} else {
					namedata = nextRaw;
				}
				activeNameRules = null;
				resolve();
			});
		});
	});
}

function extractClickedContextStrings(selectionText) {
	var orig = "";
	var trans = "";
	var el = clickedEl;
	if (el && el.nodeType === 3) {
		el = el.parentElement;
	}
	for (var depth = 0; el && depth < 3 && el.tagName !== "BODY" && el.tagName !== "HTML"; depth++) {
		var oParts = [];
		var tParts = [];
		for (var i = 0; i < el.childNodes.length; i++) {
			var ch = el.childNodes[i];
			if (ch.nodeType === 3) {
				var oVal = ch.__stvOriginal !== undefined ? ch.__stvOriginal : (ch.orgn !== undefined ? ch.orgn : ch.textContent);
				if (oVal) oParts.push(oVal);
				if (ch.textContent) tParts.push(ch.textContent);
			}
		}
		var joinedOrig = oParts.join("").trim();
		if (joinedOrig && chineseRegex.test(joinedOrig)) {
			orig = joinedOrig;
			trans = tParts.join("").trim();
			break;
		}
		if (!orig && joinedOrig) {
			orig = joinedOrig;
			trans = tParts.join("").trim();
		}
		el = el.parentElement;
	}
	if (!orig && selectionText && chineseRegex.test(selectionText)) {
		orig = selectionText.trim();
	}
	if (!trans && selectionText && !chineseRegex.test(selectionText)) {
		trans = selectionText.trim();
	}
	return { orig: orig, trans: trans };
}

async function openInlineAddNameModal(selectionText) {
	if (!document.body) return;
	await ensureNameScope();

	var existing = document.getElementById("stv-name-modal");
	if (existing && existing.parentNode) {
		existing.parentNode.removeChild(existing);
	}

	var activeSelection = (selectionText || "").trim();
	if (!activeSelection) {
		try {
			var winSel = window.getSelection();
			if (winSel) activeSelection = winSel.toString().trim();
		} catch (e) {}
	}

	var ctx = extractClickedContextStrings(activeSelection);
	var origSentence = ctx.orig;
	var transSentence = ctx.trans;

	var host = document.createElement("div");
	host.id = "stv-name-modal";
	host.setAttribute("translate", "no");
	host.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483647;";

	var shadow = host.attachShadow({ mode: "open" });
	var style = document.createElement("style");
	style.textContent = [
		":host { all: initial; position: fixed; inset: 0; z-index: 2147483647; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; }",
		".backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: flex; align-items: center; justify-content: center; padding: 16px; }",
		".panel { width: 100%; max-width: 520px; background: #ffffff; color: #0f172a; border-radius: 12px; box-shadow: 0 20px 45px rgba(0, 0, 0, 0.28); border: 1px solid #e2e8f0; overflow: hidden; }",
		".head { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }",
		".title { font-size: 14px; font-weight: 700; margin: 0; color: #0f172a; }",
		".close-x { background: transparent; border: none; font-size: 18px; line-height: 1; cursor: pointer; color: #64748b; padding: 2px 6px; border-radius: 6px; }",
		".close-x:hover { background: #e2e8f0; color: #0f172a; }",
		".body { padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; font-size: 13px; }",
		".label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: #64748b; margin-bottom: 4px; display: block; }",
		".sentence-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; max-height: 92px; overflow-y: auto; line-height: 1.7; font-size: 15px; word-break: break-all; user-select: none; }",
		".char { display: inline-block; padding: 1px 1px; border-radius: 3px; cursor: pointer; }",
		".char:hover { background: #e2e8f0; }",
		".char.sel { background: #10b981; color: #ffffff; font-weight: 600; }",
		".trans-hint { font-size: 12px; color: #475569; background: #f1f5f9; border-radius: 6px; padding: 6px 8px; max-height: 54px; overflow-y: auto; }",
		".btn-strip { display: flex; flex-wrap: wrap; gap: 6px; }",
		".chip-btn { border: 1px solid #cbd5e1; background: #ffffff; color: #1e293b; border-radius: 6px; padding: 4px 8px; font-size: 11px; font-weight: 600; cursor: pointer; font-family: inherit; }",
		".chip-btn:hover { background: #f1f5f9; border-color: #94a3b8; }",
		".chip-btn:disabled { opacity: 0.45; cursor: not-allowed; }",
		".input { width: 100%; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; font-size: 14px; font-family: inherit; color: #0f172a; background: #ffffff; }",
		".input:focus { outline: none; border-color: #10b981; box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.18); }",
		".scope-row { display: flex; gap: 10px; flex-wrap: wrap; }",
		".scope-opt { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 500; background: #ffffff; }",
		".scope-opt input { margin: 0; }",
		".footer { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; }",
		".btn { border: 1px solid transparent; border-radius: 8px; padding: 7px 14px; font-size: 13px; font-weight: 600; cursor: pointer; font-family: inherit; }",
		".btn-cancel { background: #ffffff; border-color: #cbd5e1; color: #334155; }",
		".btn-cancel:hover { background: #f1f5f9; }",
		".btn-save { background: #10b981; color: #ffffff; }",
		".btn-save:hover { background: #059669; }",
		".err { color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 6px 8px; font-size: 12px; display: none; }"
	].join("\n");

	var backdrop = document.createElement("div");
	backdrop.className = "backdrop";
	var panel = document.createElement("div");
	panel.className = "panel";

	var head = document.createElement("div");
	head.className = "head";
	var title = document.createElement("h3");
	title.className = "title";
	title.textContent = "Thêm Name nhanh (STV)";
	var closeX = document.createElement("button");
	closeX.type = "button";
	closeX.className = "close-x";
	closeX.textContent = "×";
	head.appendChild(title);
	head.appendChild(closeX);

	var body = document.createElement("div");
	body.className = "body";

	var chiInput = document.createElement("input");
	chiInput.type = "text";
	chiInput.className = "input";
	chiInput.placeholder = "Cụm từ tiếng Trung (VD: 叶凡)";

	var viInput = document.createElement("input");
	viInput.type = "text";
	viInput.className = "input";
	viInput.placeholder = "Tên tiếng Việt (VD: Diệp Phàm)";

	var errBox = document.createElement("div");
	errBox.className = "err";

	var selStart = 0;
	var selEnd = 0;
	if (origSentence) {
		if (activeSelection && chineseRegex.test(activeSelection) && origSentence.indexOf(activeSelection) !== -1) {
			selStart = origSentence.indexOf(activeSelection);
			selEnd = selStart + activeSelection.length;
		} else {
			var mRun = /[\u3400-\u9FBF]+/.exec(origSentence);
			if (mRun) {
				selStart = mRun.index;
				selEnd = Math.min(origSentence.length, selStart + Math.min(2, mRun[0].length));
			} else {
				selStart = 0;
				selEnd = Math.min(origSentence.length, 2);
			}
		}
	}

	var sentenceBox = null;
	var charSpans = [];
	function syncSelectionToUI() {
		if (!origSentence) return;
		if (selStart < 0) selStart = 0;
		if (selEnd > origSentence.length) selEnd = origSentence.length;
		if (selEnd <= selStart && origSentence.length > 0) {
			selEnd = Math.min(origSentence.length, selStart + 1);
		}
		for (var i = 0; i < charSpans.length; i++) {
			if (i >= selStart && i < selEnd) {
				charSpans[i].classList.add("sel");
			} else {
				charSpans[i].classList.remove("sel");
			}
		}
		chiInput.value = origSentence.slice(selStart, selEnd);
	}

	if (origSentence) {
		var origBlock = document.createElement("div");
		var origLabel = document.createElement("span");
		origLabel.className = "label";
		origLabel.textContent = "Chọn trên câu gốc (click chữ để chọn lại)";
		origBlock.appendChild(origLabel);

		sentenceBox = document.createElement("div");
		sentenceBox.className = "sentence-box";
		for (var cIdx = 0; cIdx < origSentence.length; cIdx++) {
			(function(idx) {
				var sp = document.createElement("span");
				sp.className = "char";
				sp.textContent = origSentence.charAt(idx);
				sp.addEventListener("click", function() {
					selStart = idx;
					selEnd = Math.min(origSentence.length, idx + 2);
					syncSelectionToUI();
				});
				charSpans.push(sp);
				sentenceBox.appendChild(sp);
			})(cIdx);
		}
		origBlock.appendChild(sentenceBox);

		var expandStrip = document.createElement("div");
		expandStrip.className = "btn-strip";
		expandStrip.style.marginTop = "6px";

		function makeExpandBtn(label, onClick) {
			var b = document.createElement("button");
			b.type = "button";
			b.className = "chip-btn";
			b.textContent = label;
			b.addEventListener("click", onClick);
			return b;
		}
		expandStrip.appendChild(makeExpandBtn("← Mở rộng", function() {
			if (selStart > 0) {
				selStart--;
				syncSelectionToUI();
			}
		}));
		expandStrip.appendChild(makeExpandBtn("Mở rộng →", function() {
			if (selEnd < origSentence.length) {
				selEnd++;
				syncSelectionToUI();
			}
		}));
		expandStrip.appendChild(makeExpandBtn("Thu trái →", function() {
			if (selEnd - selStart > 1) {
				selStart++;
				syncSelectionToUI();
			}
		}));
		expandStrip.appendChild(makeExpandBtn("← Thu phải", function() {
			if (selEnd - selStart > 1) {
				selEnd--;
				syncSelectionToUI();
			}
		}));
		origBlock.appendChild(expandStrip);
		body.appendChild(origBlock);
	}

	if (transSentence) {
		var transHint = document.createElement("div");
		transHint.className = "trans-hint";
		transHint.textContent = "Đang dịch: " + transSentence;
		body.appendChild(transHint);
	}

	var chiBlock = document.createElement("div");
	var chiLabel = document.createElement("span");
	chiLabel.className = "label";
	chiLabel.textContent = "Tiếng Trung";
	chiBlock.appendChild(chiLabel);
	chiBlock.appendChild(chiInput);
	body.appendChild(chiBlock);

	if (origSentence) {
		syncSelectionToUI();
	} else if (activeSelection && chineseRegex.test(activeSelection)) {
		chiInput.value = activeSelection;
	}

	var viBlock = document.createElement("div");
	var viLabel = document.createElement("span");
	viLabel.className = "label";
	viLabel.textContent = "Tiếng Việt & Định dạng nhanh STV";
	viBlock.appendChild(viLabel);
	if (activeSelection && !chineseRegex.test(activeSelection)) {
		viInput.value = formatNameCase(activeSelection, "title");
	} else if (transSentence && transSentence.length <= 40 && !chineseRegex.test(transSentence)) {
		viInput.value = formatNameCase(transSentence, "title");
	}
	viBlock.appendChild(viInput);

	var formatStrip = document.createElement("div");
	formatStrip.className = "btn-strip";
	formatStrip.style.marginTop = "6px";
	[
		{ label: "Hoa hết", mode: "title" },
		{ label: "Hoa chữ đầu", mode: "first" },
		{ label: "Hoa 2 đầu", mode: "first2" },
		{ label: "Thường cuối", mode: "lowerLast" },
		{ label: "Thường hết", mode: "lower" }
	].forEach(function(item) {
		var btn = document.createElement("button");
		btn.type = "button";
		btn.className = "chip-btn";
		btn.textContent = item.label;
		btn.addEventListener("click", function() {
			viInput.value = formatNameCase(viInput.value, item.mode);
			viInput.focus();
		});
		formatStrip.appendChild(btn);
	});
	viBlock.appendChild(formatStrip);
	body.appendChild(viBlock);

	var scopeBlock = document.createElement("div");
	var scopeLabel = document.createElement("span");
	scopeLabel.className = "label";
	scopeLabel.textContent = "Phạm vi lưu";
	scopeBlock.appendChild(scopeLabel);

	var scopeRow = document.createElement("div");
	scopeRow.className = "scope-row";

	var selectedScopeMode = currentNameScopeKey ? "scoped" : "global";
	if (currentNameScopeKey) {
		var optScoped = document.createElement("label");
		optScoped.className = "scope-opt";
		var rScoped = document.createElement("input");
		rScoped.type = "radio";
		rScoped.name = "stv-name-scope";
		rScoped.value = "scoped";
		rScoped.checked = true;
		rScoped.addEventListener("change", function() { if (this.checked) selectedScopeMode = "scoped"; });
		optScoped.appendChild(rScoped);
		optScoped.appendChild(document.createTextNode("Riêng: " + (currentNameScopeLabel || location.hostname)));
		scopeRow.appendChild(optScoped);
	}

	var optGlobal = document.createElement("label");
	optGlobal.className = "scope-opt";
	var rGlobal = document.createElement("input");
	rGlobal.type = "radio";
	rGlobal.name = "stv-name-scope";
	rGlobal.value = "global";
	rGlobal.checked = !currentNameScopeKey;
	rGlobal.addEventListener("change", function() { if (this.checked) selectedScopeMode = "global"; });
	optGlobal.appendChild(rGlobal);
	optGlobal.appendChild(document.createTextNode("Name chung (Mọi trang)"));
	scopeRow.appendChild(optGlobal);
	scopeBlock.appendChild(scopeRow);
	body.appendChild(scopeBlock);
	body.appendChild(errBox);

	var footer = document.createElement("div");
	footer.className = "footer";
	var cancelBtn = document.createElement("button");
	cancelBtn.type = "button";
	cancelBtn.className = "btn btn-cancel";
	cancelBtn.textContent = "Hủy";
	var saveBtn = document.createElement("button");
	saveBtn.type = "button";
	saveBtn.className = "btn btn-save";
	saveBtn.textContent = "Lưu & Cập nhật trang";
	footer.appendChild(cancelBtn);
	footer.appendChild(saveBtn);

	panel.appendChild(head);
	panel.appendChild(body);
	panel.appendChild(footer);
	backdrop.appendChild(panel);
	shadow.appendChild(style);
	shadow.appendChild(backdrop);

	function onKeyDown(e) {
		if (e.key === "Escape") {
			closeModal();
		} else if (e.key === "Enter" && (shadow.activeElement === viInput || shadow.activeElement === chiInput)) {
			e.preventDefault();
			saveBtn.click();
		}
	}
	function closeModal() {
		document.removeEventListener("keydown", onKeyDown, true);
		if (host.parentNode) {
			host.parentNode.removeChild(host);
		}
	}

	closeX.addEventListener("click", closeModal);
	cancelBtn.addEventListener("click", closeModal);
	backdrop.addEventListener("click", function(e) {
		if (e.target === backdrop) closeModal();
	});

	saveBtn.addEventListener("click", async function() {
		var src = chiInput.value.trim();
		var dst = viInput.value.trim();
		if (!src || !dst) {
			errBox.style.display = "block";
			errBox.textContent = "Vui lòng nhập đầy đủ cả tiếng Trung và tiếng Việt.";
			return;
		}
		saveBtn.disabled = true;
		try {
			await upsertNameInStorage(selectedScopeMode, src, dst);
			closeModal();
			retranslateAffectedByName(src);
		} catch (err) {
			saveBtn.disabled = false;
			errBox.style.display = "block";
			errBox.textContent = "Lưu thất bại: " + err.message;
		}
	});

	document.body.appendChild(host);
	document.addEventListener("keydown", onKeyDown, true);
	viInput.focus();
}

var clickedEl;
document.addEventListener("contextmenu", function(event){
    clickedEl = event.target;
}, false);

chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
    if(request == "copySelected") {
        if (!clickedEl) {
            sendResponse({value: ""});
            return;
        }
        var t = "";
		for(var i=0;i<clickedEl.childNodes.length;i++){
			if(clickedEl.childNodes[i].nodeType==3){
				t+=clickedEl.childNodes[i].orgn||"";
			}
		}
		sendResponse({value: t});
	}
	if(request == "copyName") {
        if (!clickedEl) {
            sendResponse({chi: "", vi: ""});
            return;
        }
        var t = "";
		var v = "";
		for(var i=0;i<clickedEl.childNodes.length;i++){
			if(clickedEl.childNodes[i].nodeType==3){
				t+=clickedEl.childNodes[i].orgn||"";
				v+=clickedEl.childNodes[i].textContent||"";
			}
		}
		sendResponse({chi: t,vi: v});
	}
	if(request && request.type == "openInlineAddName"){
		openInlineAddNameModal(request.selectionText || "");
		sendResponse({ok: true});
	}
	if(request && request.type == "translateImage"){
		if(request.imageUrl){
			createMangaReaderOverlay([request.imageUrl]);
		}
		sendResponse({status: "ok"});
	}
	if(request && request.type == "getPageStatus"){
		resolveEffectiveProfile().then(function(profile) {
			sendResponse(buildPageStatusPayload(profile));
		});
		return true;
	}
	if(request && request.type == "translatePage"){
		reapplyOrTranslate();
		sendResponse({ ok: true, pageState: pageTranslationState });
	}
	if(request && request.type == "restoreOriginal"){
		restoreOriginal();
		sendResponse({ ok: true, pageState: pageTranslationState });
	}
	if(request && request.type == "setSiteProfile"){
		if (!setting.siteProfiles) setting.siteProfiles = {};
		if (request.profile === "auto") {
			delete setting.siteProfiles[location.hostname];
		} else {
			setting.siteProfiles[location.hostname] = request.profile;
		}
		effectiveProfileCache = null;
		resolveEffectiveProfile().then(function(profile) {
			updateFloatingWidgetUI();
			if (request.retranslate) {
				if (trackedTextNodes.size > 0 || trackedAttrElements.size > 0) {
					restoreOriginal();
					trackedTextNodes.clear();
					trackedAttrElements.clear();
				}
				isUserRestoredOriginal = false;
				realtimeTranslate(true, true);
			}
			sendResponse({ ok: true, effectiveProfile: profile });
		});
		return true;
	}
});

chrome.storage.onChanged.addListener(function(changes, areaName) {
	if (areaName === "local") {
		if (changes.namedata) {
			namedata = changes.namedata.newValue || "";
			activeNameRules = null;
		}
		if (changes.scopedNamedata) {
			scopedNamedataMap = (changes.scopedNamedata.newValue && typeof changes.scopedNamedata.newValue === "object")
				? changes.scopedNamedata.newValue
				: {};
			activeNameRules = null;
		}
		return;
	}
	if (areaName !== "sync") return;
	if (changes.showbtn) {
		setting.showbtn = changes.showbtn.newValue === "true" || changes.showbtn.newValue === true;
		if (setting.showbtn) {
			showBtn();
		} else {
			removeFloatingWidget();
		}
	}
	if (changes.enable) {
		setting.enable = changes.enable.newValue === "true" || changes.enable.newValue === true;
		notifyPageStatusChanged();
	}
	if (changes.defaultProfile) {
		setting.defaultProfile = changes.defaultProfile.newValue || "auto";
		effectiveProfileCache = null;
		resolveEffectiveProfile().then(updateFloatingWidgetUI);
	}
	if (changes.siteProfiles) {
		setting.siteProfiles = changes.siteProfiles.newValue || {};
		effectiveProfileCache = null;
		resolveEffectiveProfile().then(updateFloatingWidgetUI);
	}
	if (changes.excludes) {
		var list = (changes.excludes.newValue || "").split("\n").map(function(e){return e.trim();}).filter(function(e){return e.length>0;});
		isPageExcluded = list.indexOf(location.hostname) >= 0;
		notifyPageStatusChanged();
	}
});

// Gemini generated this function

function detectMangaPageAndGetImageSrcs(options = {}) {
    const defaults = {
        minImageCount: 5,       // Minimum number of large images to consider it a manga page
        minImageWidth: 300,     // Minimum width of an image to be considered a panel
        minImageHeight: 400,    // Minimum height of an image to be considered a panel
        imageExtensions: /\.(jpe?g|png|gif|webp)$/i, // Common image file extensions
        lazyLoadAttributes: ['data-src', 'data-lazy-src', 'data-original', 'data-hiresp', 'data-srcset', 'data-bg'], // Common lazy load attributes
        placeholderSrcRegex: /^(data:image\/(gif|png|jpeg);base64,R0lGODlhAQABAIAAAAAAAP|pixel\.gif|spacer\.gif|1x1\.png|loading\.gif)/i, // Common placeholder src values
        minDomainMatchPercentage: 60, // Minimum percentage of images that must share the most common domain (0 to disable)
        filterByDominantDomain: true, // If true, only return images from the dominant domain (and data URIs)
        // For debugging:
        // verbose: false,
    };

    const config = { ...defaults, ...options };
    // const log = (...args) => { if (config.verbose) console.log('[MangaDetect]', ...args); };

    const allPageImages = Array.from(document.querySelectorAll('img'));
    const potentialMangaImages = [];

    for (const img of allPageImages) {
        // 1. Check visibility (basic check)
        let isVisible = true;
        if (img.offsetParent === null && !(img.offsetWidth > 0 && img.offsetHeight > 0)) {
            const style = window.getComputedStyle(img);
            if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
                isVisible = false;
            }
        }
        // If still no dimensions (even after style check), it's likely effectively hidden or not an image meant for display
        if (img.offsetWidth === 0 && img.offsetHeight === 0 && img.naturalWidth === 0 && img.naturalHeight === 0) {
             isVisible = false;
        }
        if (!isVisible) {
            // log('Skipping non-visible image:', img.outerHTML.substring(0, 100));
            continue;
        }

        // 2. Determine the most likely source URL (considering lazy loading)
        let rawSrc = img.src; // DOM property img.src is usually absolute
        let srcFromAttribute = false;

        // Check if current src is a placeholder or too short, then look for lazy load attributes
        if (!rawSrc || rawSrc.length < 20 || config.placeholderSrcRegex.test(rawSrc)) {
            for (const attr of config.lazyLoadAttributes) {
                if (img.hasAttribute(attr) && img.getAttribute(attr)) {
                    const lazySrc = img.getAttribute(attr);
                    // data-srcset can have multiple URLs, take the first one for simplicity
                    const firstUrl = lazySrc.split(',')[0].trim().split(' ')[0];
                    rawSrc = firstUrl;
                    srcFromAttribute = true;
                    break;
                }
            }
        }

        if (!rawSrc) {
            // log('Skipping image with no valid src found:', img.outerHTML.substring(0,100));
            continue;
        }

        let imageUrl;
        let imageHostname = null;

        try {
            // Resolve rawSrc (which might be relative if from an attribute) to an absolute URL
            const absoluteUrl = new URL(rawSrc, document.baseURI).href;

            if (absoluteUrl.startsWith('data:')) {
                // It's a data URI. Check if it's a placeholder.
                if (config.placeholderSrcRegex.test(absoluteUrl)) {
                    // log('Skipping placeholder data URI:', absoluteUrl.substring(0, 70));
                    continue;
                }
                imageUrl = absoluteUrl;
                // imageHostname remains null for data URIs
            } else if (config.imageExtensions.test(absoluteUrl)) {
                // It's a regular URL, check extension
                imageUrl = absoluteUrl;
                imageHostname = new URL(imageUrl).hostname; // Get hostname for domain checking
            } else {
                // log('Skipping non-image URL or non-data URI:', absoluteUrl);
                continue; // Not a data URI and not matching image extensions
            }
        } catch (e) {
            // log('Could not parse or resolve URL:', rawSrc, e.message);
            continue; // Invalid URL
        }

        // 3. Check image dimensions
        const imgWidth = img.naturalWidth || img.offsetWidth;
        const imgHeight = img.naturalHeight || img.offsetHeight;

        if (imgWidth >= config.minImageWidth && imgHeight >= config.minImageHeight) {
            potentialMangaImages.push({
                element: img,
                src: imageUrl,
                width: imgWidth,
                height: imgHeight,
                hostname: imageHostname
            });
            // log('Potential image found:', imageUrl, `(${imgWidth}x${imgHeight})`, 'Host:', imageHostname || 'N/A (data URI)');
        } else {
            // log('Skipping image due to small dimensions:', imageUrl, `(${imgWidth}x${imgHeight})`);
        }
    }

    // log(`Found ${potentialMangaImages.length} potential images after initial filtering.`);

    // 4. Check if we have enough images to even consider further
    if (potentialMangaImages.length < config.minImageCount) {
        // log(`Failed: Not enough potential images (${potentialMangaImages.length}) to meet minImageCount (${config.minImageCount}).`);
        return null;
    }

    let imagesToConsiderForOutput = [...potentialMangaImages];

    // 5. Domain consistency check
    if (config.minDomainMatchPercentage > 0 && imagesToConsiderForOutput.length > 0) {
        const hostnameCounts = {};
        const imagesWithHostnames = imagesToConsiderForOutput.filter(imgInfo => imgInfo.hostname);

        if (imagesWithHostnames.length > 0) {
            for (const imgInfo of imagesWithHostnames) {
                hostnameCounts[imgInfo.hostname] = (hostnameCounts[imgInfo.hostname] || 0) + 1;
            }

            let dominantHostname = null;
            let maxCount = 0;
            for (const hostname in hostnameCounts) {
                if (hostnameCounts[hostname] > maxCount) {
                    maxCount = hostnameCounts[hostname];
                    dominantHostname = hostname;
                }
            }

            // Calculate percentage based on images that *have* a hostname.
            const matchPercentage = (maxCount / imagesWithHostnames.length) * 100;
            // log(`Dominant hostname: '${dominantHostname}' with ${maxCount} images. Match percentage: ${matchPercentage.toFixed(1)}% (Threshold: ${config.minDomainMatchPercentage}%)`);

            if (matchPercentage < config.minDomainMatchPercentage) {
                // log(`Failed: Domain consistency check. Match percentage ${matchPercentage.toFixed(1)}% is less than ${config.minDomainMatchPercentage}%.`);
                return null; // Fails domain consistency
            }

            if (config.filterByDominantDomain && dominantHostname) {
                const originalCount = imagesToConsiderForOutput.length;
                imagesToConsiderForOutput = imagesToConsiderForOutput.filter(imgInfo => {
                    return imgInfo.hostname === dominantHostname || !imgInfo.hostname; // Keep dominant domain images + data URIs
                });
                // log(`Filtered by dominant domain. Kept ${imagesToConsiderForOutput.length} out of ${originalCount} images.`);

                // Re-check minImageCount after filtering, as we might have dropped too many
                if (imagesToConsiderForOutput.length < config.minImageCount) {
                    // log(`Failed: Not enough images (${imagesToConsiderForOutput.length}) after filtering by dominant domain to meet minImageCount (${config.minImageCount}).`);
                    return null;
                }
            }
        } else if (imagesToConsiderForOutput.some(img => img.src && !img.src.startsWith('data:'))) {
            // This case: there are non-dataURI images, but none yielded a hostname (e.g., all invalid URLs after trying to parse)
            // If domain consistency is required, this should be a failure.
            // log("Failed: Domain consistency check required, but no valid hostnames found for external images.");
            return null;
        }
        // If all images are data URIs, imagesWithHostnames.length will be 0, and this check is effectively bypassed, which is fine.
    }

    // 6. If we passed all checks and still have enough images
    if (imagesToConsiderForOutput.length >= config.minImageCount) {
        // Sort images by their visual position on the page (top-to-bottom, then left-to-right)
        imagesToConsiderForOutput.sort((a, b) => {
            const rectA = a.element.getBoundingClientRect();
            const rectB = b.element.getBoundingClientRect();
            if (rectA.top !== rectB.top) {
                return rectA.top - rectB.top;
            }
            return rectA.left - rectB.left;
        });

        // log(`Success! Detected as manga page. Returning ${imagesToConsiderForOutput.length} image SRCs.`);
        return imagesToConsiderForOutput.map(imgInfo => imgInfo.src);
    }

    // log("Failed: Final check, not enough images or other criteria not met.");
    return null; // Not detected as a manga page
}


function showComicBtn(){
	if (!isTopFrame) return;
	if (!document.body || document.getElementById("stv-comic-btn")) return;
	var btn=document.createElement("button");
	btn.id = "stv-comic-btn";
	btn.type = "button";
	btn.setAttribute("translate", "no");
	btn.setAttribute("style","display:block;position:fixed;bottom:72px;right:16px; width:44px;height:44px;background-color:rgba(15,23,42,0.88);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:50%;font-size:11px;font-weight:600;text-align:center;z-index:2147483646;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.25);");
	btn.textContent = "Dịch Ảnh";
	btn.onclick = function(){
		createMangaReaderOverlay();
	};
	document.body.appendChild(btn);
}

function createMangaReaderOverlay(imgs) {
    const existingOverlay = document.getElementById('manga-reader-overlay');
    if (existingOverlay && existingOverlay.parentNode) {
        existingOverlay.parentNode.removeChild(existingOverlay);
    }

    // Create the main overlay container
    const overlay = document.createElement('div');
    overlay.id = 'manga-reader-overlay';
    overlay.setAttribute('translate', 'no');
    
    // Create styles dynamically
	var imgUrls = (imgs && imgs.length ? imgs : detectMangaPageAndGetImageSrcs()) || [];
    const style = document.createElement('style');
    style.textContent = `
        #manga-reader-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-color: rgba(0, 0, 0, 0.9);
            z-index: 2147483647;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            font-family: 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
            opacity: 0;
            animation: stvMangaFadeIn 0.3s ease-out forwards;
        }
        
        @keyframes stvMangaFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        
        #manga-reader-overlay .manga-reader-container {
            width: 90%;
            height: 90%;
            background-color: #1a1a1a;
            border-radius: 8px;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            transform: scale(0.95);
            animation: stvMangaScaleUp 0.3s ease-out 0.1s forwards;
        }
        
        @keyframes stvMangaScaleUp {
            from { transform: scale(0.95); }
            to { transform: scale(1); }
        }
        
        #manga-reader-overlay .manga-reader-header {
            background-color: #252525;
            padding: 12px 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #333;
        }
        
        #manga-reader-overlay .manga-reader-title {
            color: #f0f0f0;
            font-size: 16px;
            font-weight: 600;
            margin: 0;
        }
        
        #manga-reader-overlay .manga-reader-close {
            background-color: #e63946;
            color: white;
            border: none;
            border-radius: 4px;
            padding: 6px 12px;
            font-size: 14px;
            cursor: pointer;
            transition: all 0.2s ease;
        }
        
        #manga-reader-overlay .manga-reader-close:hover {
            background-color: #d62839;
            transform: translateY(-1px);
        }
        
        #manga-reader-overlay .manga-reader-close:active {
            transform: translateY(0);
        }
        
        #manga-reader-overlay .manga-reader-content {
            flex: 1;
            overflow-y: auto;
            padding: 20px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
        }
        
        /* Custom scrollbar */
        #manga-reader-overlay .manga-reader-content::-webkit-scrollbar {
            width: 8px;
        }
        
        #manga-reader-overlay .manga-reader-content::-webkit-scrollbar-track {
            background: #252525;
        }
        
        #manga-reader-overlay .manga-reader-content::-webkit-scrollbar-thumb {
            background-color: #444;
            border-radius: 4px;
        }
        
        #manga-reader-overlay .manga-reader-content::-webkit-scrollbar-thumb:hover {
            background-color: #555;
        }
		#manga-reader-overlay .language-selector-container {
			display: flex;
			gap: 10px;
		}
		#manga-reader-overlay select {
			background-color: #333;
			color: #f0f0f0;
			border: 1px solid #444;
			border-radius: 4px;
			padding: 6px 10px;
			font-size: 14px;
			cursor: pointer;
		}
		#manga-reader-overlay select:hover {
			background-color: #444;
			border-color: #555;
		}
		#manga-reader-overlay select:focus {
			outline: none;
			border-color: #e63946;
			box-shadow: 0 0 0 2px rgba(230, 57, 70, 0.5);
		}
    `;
    
    // Create the manga reader container
    const readerContainer = document.createElement('div');
    readerContainer.className = 'manga-reader-container';
    
    // Create the header with close button
    const header = document.createElement('div');
    header.className = 'manga-reader-header';
    
    const title = document.createElement('h3');
    title.className = 'manga-reader-title';
    title.textContent = '';
	const originalLanguageSelector = document.createElement('select');
	originalLanguageSelector.innerHTML = `
		<option value="auto">Tự động</option>
		<option value="english">Tiếng Anh</option>
		<option value="japanese">Tiếng Nhật</option>
		<option value="chinese">Tiếng Trung</option>
		<option value="korea">Tiếng Hàn</option>
	`;
	const targetLanguageSelector = document.createElement('select');
	targetLanguageSelector.innerHTML = `
		<option value="vi">Tiếng Việt</option>
		<option value="en">Tiếng Anh</option>
		<option value="ja">Tiếng Nhật</option>
		<option value="zh">Tiếng Trung</option>
		<option value="ko">Tiếng Hàn</option>
	`;
	const languageSelectorContainer = document.createElement('div');
	languageSelectorContainer.className = 'language-selector-container';
	languageSelectorContainer.style.display = 'flex';
	languageSelectorContainer.style.gap = '10px';
	languageSelectorContainer.appendChild(originalLanguageSelector);
	languageSelectorContainer.appendChild(targetLanguageSelector);
	header.appendChild(languageSelectorContainer);

	const pageWidthSelector = document.createElement('select');
	pageWidthSelector.innerHTML = `
		<option value="max">Tự động</option>
		<option value="1200">1200px</option>
		<option value="900">900px</option>
		<option value="600">600px</option>
		<option value="400">400px</option>
	`;
	
	header.appendChild(pageWidthSelector);
    
    const closeButton = document.createElement('button');
    closeButton.className = 'manga-reader-close';
    closeButton.innerHTML = '&times;'; // Close icon

    let isClosing = false;
    const onKeyDown = (e) => {
        if (e.key === 'Escape') {
            closeOverlay();
        }
    };
    const closeOverlay = () => {
        if (isClosing) return;
        isClosing = true;
        document.removeEventListener('keydown', onKeyDown);
        overlay.style.animation = 'stvMangaFadeIn 0.3s ease-out reverse forwards';
        setTimeout(() => {
            if (overlay.parentNode) {
                overlay.parentNode.removeChild(overlay);
            }
        }, 300);
    };
    closeButton.addEventListener('click', closeOverlay);
    
    header.appendChild(title);
    header.appendChild(closeButton);
    
    // Create the content area
    const content = document.createElement('div');
    content.className = 'manga-reader-content';
    
    const COMIC_TRANSLATOR_ORIGIN = "https://sangtacviet.app";
    content.innerHTML = `<iframe class="stv-translator" src="https://sangtacviet.app/comictranslator.php?isolated=true&langhint=auto" style="width:100%;height:100%;border:none;"></iframe>`;
    const frame = content.querySelector("iframe");
	frame.addEventListener("load", function() {
		if (!frame.contentWindow) return;
		frame.contentWindow.postMessage({ type: "setOriginalLanguage", originalLanguage: originalLanguageSelector.value }, COMIC_TRANSLATOR_ORIGIN);
		frame.contentWindow.postMessage({ type: "setTargetLanguage", targetLanguage: targetLanguageSelector.value }, COMIC_TRANSLATOR_ORIGIN);
		frame.contentWindow.postMessage({ type: "setComicImgUrls", data: imgUrls }, COMIC_TRANSLATOR_ORIGIN);
	});
	frame.reload = function() {
		frame.src = frame.src; // Reload the iframe
	}

	const saveUserSetting = (id, value) => {
		chrome.storage.sync.set({ [id]: value }, () => {
			void chrome.runtime.lastError;
		});
	}
	originalLanguageSelector.addEventListener('change', function() {
		if (frame.contentWindow) {
			frame.contentWindow.postMessage({
				type: "setOriginalLanguage",
				originalLanguage: originalLanguageSelector.value
			}, COMIC_TRANSLATOR_ORIGIN);
		}
		saveUserSetting('comicOriginalLanguage', this.value);
	});

	targetLanguageSelector.addEventListener('change', function() {
		if (frame.contentWindow) {
			frame.contentWindow.postMessage({
				type: "setTargetLanguage",
				targetLanguage: this.value
			}, COMIC_TRANSLATOR_ORIGIN);
		}
		saveUserSetting('comicTargetLanguage', this.value);
	});
	pageWidthSelector.addEventListener('change', function() {
		const width = this.value;
		const stvTranslator = content.querySelector('.stv-translator');
		if (stvTranslator) {
			if (width === 'max') {
				stvTranslator.style.width = '100%';
			} else {
				stvTranslator.style.width = width + 'px';
			}
			if (frame.contentWindow) {
				frame.contentWindow.postMessage({
					type: "setPageWidth",
					pageWidth: width
				}, COMIC_TRANSLATOR_ORIGIN);
			}
		}
		saveUserSetting('comicPageWidth', this.value);
	});

	const loadUserSettingFor = (id, select, callBack) => {
		chrome.storage.sync.get(id, (data) => {
			var newValue = data[id];
			if (newValue !== undefined && newValue !== null) {
				select.value = newValue;
				select.querySelectorAll('option').forEach(option => {
					if (option.value === newValue) {
						option.selected = true;
					} else {
						option.selected = false;
					}
				});
				if (callBack) {
					callBack(newValue);
				}
			}
		});
	}
	// Load user settings for language selectors and page width
	loadUserSettingFor('comicOriginalLanguage', originalLanguageSelector);
	loadUserSettingFor('comicTargetLanguage', targetLanguageSelector);
	loadUserSettingFor('comicPageWidth', pageWidthSelector, function(value) {
		pageWidthSelector.dispatchEvent(new Event('change'));
	});
    // Assemble all components
    readerContainer.appendChild(header);
    readerContainer.appendChild(content);
    overlay.appendChild(style);
    overlay.appendChild(readerContainer);
    
    // Add to document
    document.body.appendChild(overlay);
    
    // Close with ESC key
    document.addEventListener('keydown', onKeyDown);
}

window.addEventListener('load', () => {
    if (!isTopFrame) return;
    setTimeout(() => { // Give a little extra time for JS layout changes or lazy loads
        if (!setting.enable || isPageExcluded) return;
        var srcs = detectMangaPageAndGetImageSrcs();
        if (srcs) {
            document.body.classList.add('manga-detected');
            showComicBtn();
        }
    }, 4000);
});

