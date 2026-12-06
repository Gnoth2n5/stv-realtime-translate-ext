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
function containFloatAndAbsolute(el){
	for(var i=0;i<el.children.length;i++){
		var stl = getComputedStyle(el.children[i]);
		if( stl.display=="absolute")return true;
	}
	return false;
}
function isIgnore(el){
	if(!el) return false;
	if(el.id=="surf-menubar" || el.id=="mainbar" || el.id=="stv-floating-widget" || el.id=="manga-reader-overlay"){
		return true;
	}
	return false;
}
function textScaling(basetext,newtext){

}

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
	enableajax:false,
	enablescript:true,
	strictarial:false,
	showbtn:false,
	stvserver: "comic.sangtacvietcdn.xyz/tsm.php?cdn=",
	defaultProfile: "auto",
	siteProfiles: {}
}
var namedata = "";
var namedatacache = null;
function escapeRegExp(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function replaceName(text){
	var t = text;
	if(namedatacache){
		for(var i=0;i<namedatacache.length;i++){
			t = t.replace(namedatacache[i][0], namedatacache[i][1]);
		}
		return t;
	}
	namedatacache = [];
	var n = (namedata || "").split("\n");
	for(var i=0;i<n.length;i++){
		var line = n[i].trim();
		if(!line) continue;
		var eqIdx = line.indexOf("=");
		if(eqIdx <= 0) continue;
		var src = line.slice(0, eqIdx);
		var dst = line.slice(eqIdx + 1);
		if(src && dst){
			var r = new RegExp(escapeRegExp(src),"g");
			namedatacache.push([r,dst]);
			t = t.replace(r, dst);
		}
	}
	return t;
}
chrome.storage.sync.get([
		"enable",
		"heightauto",
		"widthauto",
		"scaleauto",
		"enableajax",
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
	var boolKeys = ["enable", "heightauto", "widthauto", "scaleauto", "enableajax", "enablescript", "strictarial", "showbtn"];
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
	if (typeof result["namedata"] === "string") {
		namedata = result["namedata"];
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
			console.log("Page excluded from auto translation: " + pageDomain);
		}
	}
	enableRemoveOverflow = !(setting.heightauto === false && setting.widthauto === false && setting.scaleauto === false);
	if (setting.showbtn) {
		if (document.body) {
			showBtn();
		} else {
			window.addEventListener("DOMContentLoaded", showBtn, { once: true });
		}
	}
	startScript();
});
function insertClearfix(node){
	var clearfix = document.createElement("div");
	clearfix.setAttribute("calculated", "true");
	clearfix.setAttribute("style", "clear:both");
	node.appendChild(clearfix);
}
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

			if(fontsize - multiply < 10){
				e.style.fontSize="10px";
			}else
			e.style.fontSize=(fontsize - multiply) +"px";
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

var realtimeTranslateLock = false;
var chineseRegex = /[\u3400-\u9FBF]/;
function recurTraver(node,arr,tarr){
	if(!node)return;
	if(node.nodeType === 1 && isIgnore(node)) return;
	for(var i=0;i<node.childNodes.length;i++){
		var child = node.childNodes[i];
		if(child.nodeType == 3){
			if(chineseRegex.test(child.textContent)){
				arr.push( child );
				tarr.push( child.textContent );
			}
		}else if(child.nodeType == 1){
			if(child.tagName!="SCRIPT" && child.tagName!="STYLE" && child.tagName!="NOSCRIPT" && !isIgnore(child))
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
var oldSend = XMLHttpRequest.prototype.send;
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

function restoreOriginal() {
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

function hasChildBlockElements(el) {
	for (var i = 0; i < el.children.length; i++) {
		var child = el.children[i];
		if (STANDARD_BLOCK_TAGS.has(child.tagName)) return true;
		if (hasChildBlockElements(child)) return true;
	}
	return false;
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

function collectStandardUnits(root, units) {
	if (!root) return;
	if (root.nodeType === 1 && isStandardIgnoredElement(root)) return;

	if (root.shadowRoot && !isIgnore(root)) {
		monitorShadowRootMutation(root.shadowRoot);
		collectStandardUnits(root.shadowRoot, units);
	}

	if (root.nodeType === 1 && !hasChildBlockElements(root)) {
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
			} else if (STANDARD_BLOCK_TAGS.has(child.tagName) || hasChildBlockElements(child)) {
				flushPending();
				collectStandardUnits(child, units);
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

async function realtimeTranslateStandard() {
	var units = [];
	var titleEl = q("title")[0];
	if (titleEl) {
		collectStandardUnits(titleEl, units);
	}
	if (document.body) {
		collectStandardUnits(document.body, units);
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
		// Chunk units into ~2200 char groups so viewport renders immediately
		var CHUNK_CHARS = 2200;
		var CHUNK_COUNT = 25;
		var idx = 0;
		while (idx < units.length) {
			if (isUserRestoredOriginal) break;
			var chunkUnits = [];
			var charSum = 0;
			while (idx < units.length && chunkUnits.length < CHUNK_COUNT) {
				var len = units[idx].serialized.length;
				if (chunkUnits.length > 0 && charSum + len > CHUNK_CHARS) break;
				chunkUnits.push(units[idx]);
				charSum += len;
				idx++;
			}
			var translations = await sendStandardBatch(chunkUnits.map(function(u) { return u.serialized; }));
			if (isUserRestoredOriginal) break;
			isApplyingOwnDomChanges = true;
			try {
				for (var j = 0; j < chunkUnits.length; j++) {
					if (translations[j]) {
						applyTranslatedStandardUnit(chunkUnits[j], translations[j]);
					}
				}
			} finally {
				isApplyingOwnDomChanges = false;
			}
		}

		if (!isUserRestoredOriginal && attrItems.length > 0) {
			var attrTranslations = await sendStandardBatch(attrItems.map(function(a) { return a.text; }));
			if (!isUserRestoredOriginal) {
				isApplyingOwnDomChanges = true;
				try {
					for (var k = 0; k < attrItems.length; k++) {
						var item = attrItems[k];
						var translatedAttr = attrTranslations[k];
						if (!translatedAttr) continue;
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
}

async function realtimeTranslate(defered,btn){
	if (!btn) {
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
		await realtimeTranslateStandard();
		return;
	}

	if(isChinese){
		attachAjaxRoot();
	}
	var totranslist =[];
	var transtext =[];
	var currnode = document.body;
	recurTraver(q("title")[0],totranslist,transtext);
	recurTraver(currnode,totranslist,transtext);
	if(totranslist.length > 0){
		var transtext2 = transtext.join("=|==|=");
		var isjk = await isJK(transtext2);
		if(isjk && !defered){
			console.log("defer");
			setTimeout(function(){
				console.log("defered");
				realtimeTranslate(true);
			},2000);
			return;
		}
		if(!isChinese){
			var newlen = transtext2.replace(/[\u3400-\u9FBF]+/g,"").length;
			if(transtext2.length - newlen > 200){
				isChinese=true;
			}
		}
		pageTranslationState = "translating";
		updateFloatingWidgetUI();
		var ajax = new XMLHttpRequest();
		ajax.onreadystatechange = function() {
			if (this.readyState == 4 && this.status == 200) {
				if (isUserRestoredOriginal) return;
				var translateds = this.responseText.split("=|==|=");
				isApplyingOwnDomChanges = true;
				try {
					for(var i=0;i<totranslist.length;i++){
						if (translateds[i] !== undefined) {
							totranslist[i].textContent = translateds[i];
							recordTranslatedTextNode(totranslist[i], transtext[i], translateds[i]);
						} else {
							totranslist[i].orgn = transtext[i];
						}
						if(totranslist[i].parentElement && !totranslist[i].parentElement.popable){
							totranslist[i].parentElement.addEventListener("mouseenter", poporgn);
							totranslist[i].parentElement.popable = true;
						}
					}
				} finally {
					isApplyingOwnDomChanges = false;
				}
				if(isChinese){
					if(enableRemoveOverflow)
						removeOverflow();
					invokeOnChinesePage();
				}
				pageTranslationState = "translated";
				updateFloatingWidgetUI();
			} else if (this.readyState == 4) {
				pageTranslationState = (trackedTextNodes.size > 0 || trackedAttrElements.size > 0) ? "translated" : "idle";
				updateFloatingWidgetUI();
			}
		};
		ajax.open("POST", "//"+setting.stvserver+"/", true);
		ajax.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
		oldSend.apply(ajax,[ "sajax=trans&content="+encodeURIComponent( replaceName(transtext2) ) ]);
	}
	var totranslist2 =[];
	var transtext3 =[];
	translatePlaceholder( totranslist2,transtext3 );	
	if(totranslist2.length > 0){
		var transtext4 = transtext3.join("=|==|=");
		var ajax2 = new XMLHttpRequest();
		ajax2.onreadystatechange = function() {
			if (this.readyState == 4 && this.status == 200) {
				if (isUserRestoredOriginal) return;
				var translateds = this.responseText.split("=|==|=");
				isApplyingOwnDomChanges = true;
				try {
					for(var i=0;i<translateds.length;i++){
						var obj=translateds[i].split("<obj>");
						var targetEl = totranslist2[obj[0]];
						if(!targetEl) continue;
						if(obj[1]=="title"){
							recordTranslatedAttr(targetEl, "title", targetEl.title, obj[2]);
							targetEl.title = obj[2];
						}else
						if(obj[1]=="btnval"){
							recordTranslatedAttr(targetEl, "value", targetEl.value, obj[2]);
							targetEl.value = obj[2];
						}else
						if(obj[1]=="plchd"){
							recordTranslatedAttr(targetEl, "placeholder", targetEl.placeholder, obj[2]);
							targetEl.placeholder = obj[2];
						}
					}
				} finally {
					isApplyingOwnDomChanges = false;
				}
			}
		};
		ajax2.open("POST", "//"+setting.stvserver+"/", true);
		ajax2.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
		oldSend.apply(ajax2,[ "sajax=trans&content="+encodeURIComponent( replaceName(transtext4) ) ]);
	}
}


function attachAjax(){
	var oldSend2 = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function(){
	 	this.onloadend=function(){
			if(this.responseText.length>10){
				document.dispatchEvent(new CustomEvent('CallTranslator',{}));
			}
		}
		oldSend2.apply(this, arguments);
	}
}
function attachAjaxRoot(fun){
	if(!setting.enableajax)return;
	var script = document.createElement('script');
	script.textContent = attachAjax.toString()+"attachAjax()";
	(document.head||document.documentElement).appendChild(script);
	script.remove();
	document.addEventListener('CallTranslator', function () {
		if (!isUserRestoredOriginal) {
			setTimeout(realtimeTranslate, 0);
		}
	});

	attachAjaxRoot=function(){};
}	
function runOnMainContext(s){
	var script = document.createElement('script');
	script.textContent = s;
	(document.head||document.documentElement).appendChild(script);
	script.remove();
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
	if(isChinese && setting.enablescript){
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
	//realtimeTranslate();
}
startScript();

var hostname;
var path;
var hostpath;
var hash;
var protocol;
var file;
var stv="//trans.sangtacviet.com/";
var step=0;
function readVar(){
	var url = decodeURIComponent(location.search.split("=")[1]);
	if(url.substring(0, 5)=="https"||url.substring(0,4)=="http"){
		var urlpart=url.split("/")
		protocol=urlpart[0]+"//";
		hostname=urlpart[2];
		urlpart.shift();
		urlpart.shift();
		urlpart.shift();
		file=urlpart.pop();
		path="/"+urlpart.join("/");
		hostpath=hostname+path;
	}
}

function lnk(a){
	if(step==0)
	return stv+encodeURIComponent(a);
	else {
		return a;
	}
}
function pureUrl(url){
	step=0;
	return makeUrl(url)
}
function makeUrl(url){
	if(url==null)return "";
	if(url.match(/^https?:\/\//)){
		if(url.indexOf("sangtacviet.com/")>0)return url;
		return lnk(url);
	}else
	if(url.substring(0,2)=="//")
	{
		if(url.indexOf("sangtacviet.com/")>0)return url;
		return lnk(protocol+url.substring(2));
	}else
	if(url.charAt(0)=="/"){
		return lnk(protocol+hostname+url);
	}else
	if(url.match(/^(javascript:|mailto:)/)||url.charAt(0)=="#")
	{
		return url;
	}else
	{
		return lnk(protocol+hostname+path+"/"+url);
	}
}
function attachAnchor(node) {
	if(location.search=="")return;
	step=0;
	var multab=getCookie("allowmultitab");
	if(node){
		node.querySelectorAll('a').forEach(function(e) {
			var newurl=makeUrl(e.getAttribute("href"));
			e.setAttribute("href", newurl);
			if(!multab){
				e.setAttribute("target", "_self");
			}
		});
	}else
	q(':not([id="mainbar"]) a').forEach(function(e) {
		var newurl=makeUrl(e.getAttribute("href"));
		e.setAttribute("href", newurl);
		if(!multab){
			e.setAttribute("target", "_self");
		}
	});
}
function attachImage() {
	step=1;
	q(':not([id="mainbar"]) img').forEach(function(e) {
		var newurl=makeUrl(e.getAttribute("src"));
		e.setAttribute("onerror", "");
		e.setAttribute("src", newurl);
	});
}
function attachForm(){
	step=0;
	q(':not([id="mainbar"]) form').forEach(function(e) {
		var newurl=makeUrl(e.getAttribute("action"));
		if(gbk!=null && gbk==true){
			var elem = document.createElement("input");
			elem.setAttribute("type", "hidden");
			elem.setAttribute("name", "stv_gbk");
			elem.setAttribute("value", "true");
			e.appendChild(elem);
		}
		e.setAttribute("baseorigin", e.getAttribute("action"));
		e.setAttribute("action", newurl);
		if(e.method && e.method.toLowerCase() =="get"){
			var oldsubmit = function(){};
			if(e.onsubmit){
				oldsubmit = e.onsubmit;
			}
			e.onsubmit = function(){
				event.preventDefault();
				var qrstring = $(this).serialize();
				var baseorigin = this.getAttribute("baseorigin");
				if(baseorigin.indexOf("?") < 0){
					baseorigin+="?";
				}
				baseorigin+=qrstring;
				step=0;
				baseorigin = makeUrl(baseorigin);
				if(this.target=="_blank"){
					window.open(baseorigin);
				}else{
					location = baseorigin;
				}
			}
		}
	});
}
function attachCss(){
	step=1;
	q('link[rel="stylesheet"]').forEach(function(e) {
		if(!e.getAttribute("href")){
			return;
		}
		var newurl=makeUrl(e.getAttribute("href"));
		e.setAttribute("href", newurl);
	});
}
function attachIframe(){
	step=1;
	q('iframe').forEach(function(e) {
		if(e.id=="navigatebar"){

		}else{
			var newurl=makeUrl(e.getAttribute("src"));
			e.setAttribute("src", newurl);
		}
	});
}
function attachSelect(){
	step=1;
	q('select').forEach(function(e) {
		if(e.getAttribute("onchange")!=null){
			if(e.getAttribute("onchange").match(/location(?:\.href)? *= *.*?/)){
				e.setAttribute("onchange", e.getAttribute("onchange").replace(/location(?:\.href)? *= *([^ ;]+);?/,function(match,p1){
					return "location=pureUrl("+p1.trim(';')+")";
				}));
			}
		}
	});
}
function attachOnclick(){
	step=1;
	q('[onclick]').forEach(function(e) {
		if(e.getAttribute("onclick")!=null){
			if(e.getAttribute("onclick").match(/location(?:\.href)? *= *.*?/)){
				e.setAttribute("onclick", e.getAttribute("onclick").replace(/location(?:\.href)? *= *([^ ;]+)(;)?/g,function(match,p1,p2){
					return "location=pureUrl("+p1.trim(';')+")"+(p2||"");
				}));
			}
		}
	});
}
function attachAll(){
	if(location.search=="")return;
	readVar();
	attachAnchor();
	attachImage();
	attachForm();
	attachCss();
	attachIframe();
	attachOnclick();
	attachSelect();
	if(detectContent()){
		if(window.loadStvConfig){
			if(!window.$){
				q("[surc]")[0].src="/jqr.js";
			}
		}
	}
}
function stripScripts(s) {
    var div = document.createElement('div');
    div.innerHTML = s;
    var scripts = div.getElementsByTagName('script');
    var i = scripts.length;
    while (i--) {
      scripts[i].parentNode.removeChild(scripts[i]);
    }
    return div.innerText;
}
function detectContent(){
	var dlist = document.querySelectorAll("div[class], div[id]");
	var ranking ={};
	var rankingarr = [];
	var dupli = {};
	for(var i=0;i<dlist.length;i++){
		var identity = "div" + (dlist[i].hasAttribute("class")?"."+dlist[i].getAttribute("class").replace(/ +/g, "."):"") + 
			(dlist[i].hasAttribute("id")?"#"+dlist[i].getAttribute("id"):"");
		if(identity in dupli){
			continue;
		}
		if(identity in ranking){
			delete ranking[identity];
			dupli[identity] = true;
		}else{
			var htmllen = dlist[i].innerHTML.replace(/>[^<]*?</g,"><").replace(/<i h=[^>]+><\/i>/g,"").length;
			var textlen = stripScripts(dlist[i].innerHTML).length;
			if(textlen > 7000 && textlen - htmllen > 5000){
				ranking[identity] = true;
				rankingarr.push({
					identity: identity,
					element: dlist[i]
				});
			}
		}
	}
	var contentdiv=false;
	for(var i=rankingarr.length - 1;i>=0 && !contentdiv;i--){
		if(rankingarr[i].identity in ranking){
			contentdiv=rankingarr[i].element;
		}
	}
	console.log(contentdiv);
	if(contentdiv){
		contentdiv.setAttribute("id", "maincontent");
		return true;
	}else{
		try {
			g("bigmaincontent").setAttribute("id", "maincontent");
		} catch(e) {
			console.log(e);
		}
		return false;
	}
}
var clickedEl;
document.addEventListener("contextmenu", function(event){
    clickedEl = event.target;
}, false);

chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
    if(request == "copySelected") {
        
        var t = "";
		for(var i=0;i<clickedEl.childNodes.length;i++){
			if(clickedEl.childNodes[i].nodeType==3){
				t+=clickedEl.childNodes[i].orgn||"";
			}
		}
		sendResponse({value: t});
	}
	if(request == "copyName") {
        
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
	if(request && request.type == "translateImage"){
		if(request.imageUrl){
			createMangaReaderOverlay([request.imageUrl]);
		}
		sendResponse({status: "ok"});
	}
	if(request && request.type == "getPageStatus"){
		resolveEffectiveProfile().then(function(profile) {
			var host = location.hostname;
			sendResponse({
				hostname: host,
				effectiveProfile: profile,
				siteOverride: (setting.siteProfiles && setting.siteProfiles[host]) || "auto",
				defaultProfile: setting.defaultProfile,
				pageState: pageTranslationState,
				isExcluded: isPageExcluded,
				trackedCount: trackedTextNodes.size + trackedAttrElements.size
			});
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
	}
	if (changes.namedata) {
		namedata = changes.namedata.newValue || "";
		namedatacache = null;
	}
});

function detectComicImage(){
	var eles = q(`
		[style*="background-image"],
		[style*="background"],
		[style*="src"],
		img[src],
		img[srcset],
		img[data-src],
		img[data-srcset],
		canvas,
	`);
	var detectedElementType = null;
	var windowWidth = window.innerWidth;
	var windowHeight = window.innerHeight;
	var accumulatedArea = 0;
	var accumulatedAreaThreshold = 0.5 * windowWidth * windowHeight;
	for (var i = 0; i < eles.length; i++) {
		var el = eles[i];
		var stl = getComputedStyle(el);
		if (stl.display == "none" || stl.visibility == "hidden") {
			continue;
		}
		if (el.tagName == "IMG" && el.src) {
			if (el.naturalWidth > windowWidth * 0.5 && el.naturalHeight > windowHeight * 0.5) {
				detectedElementType = "img";
				break;
			}
		} else if (stl.backgroundImage && stl.backgroundImage != "none") {
			var bgImageUrl = stl.backgroundImage.slice(4, -1).replace(/"/g, "");
			if (bgImageUrl) {
				detectedElementType = "background";
				break;
			}
		} else if (stl.background && stl.background != "none") {
			var bgUrl = stl.background.slice(4, -1).replace(/"/g, "");
			if (bgUrl) {
				detectedElementType = "background";
				break;
			}
		} else if (stl.src && stl.src != "none") {
			var srcUrl = stl.src.slice(4, -1).replace(/"/g, "");
			if (srcUrl) {
				detectedElementType = "src";
				break;
			}
		} else if (stl.srcset && stl.srcset != "none") {
			var srcsetUrl = stl.srcset.slice(4, -1).replace(/"/g, "");
			if (srcsetUrl) {
				detectedElementType = "srcset";
				break;
			}
		}
		else if (stl["data-src"] && stl["data-src"] != "none") {
			var dataSrcUrl = stl["data-src"].slice(4, -1).replace(/"/g, "");
			if (dataSrcUrl) {
				detectedElementType = "data-src";
				break;
			}
		} else if (stl["data-srcset"] && stl["data-srcset"] != "none") {
			var dataSrcsetUrl = stl["data-srcset"].slice(4, -1).replace(/"/g, "");
			if (dataSrcsetUrl) {
				detectedElementType = "data-srcset";
				break;
			}
		} else if (el.tagName == "CANVAS") {
			detectedElementType = "canvas";
			var canvasWidth = el.width;
			var canvasHeight = el.height;
			var canvasArea = canvasWidth * canvasHeight;
			accumulatedArea += canvasArea;
			if (accumulatedArea > accumulatedAreaThreshold) {
				break;
			}
			break;
		}
	}
}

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
	var btn=document.createElement("button");
	btn.setAttribute("style","display:block;position:fixed;bottom:72px;right:16px; width:44px;height:44px;background-color:rgba(15,23,42,0.88);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:50%;font-size:11px;font-weight:600;text-align:center;z-index:2147483646;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.25);");
	btn.innerHTML = "Dịch Ảnh";
	btn.onclick = function(){
		createMangaReaderOverlay();
	}
	document.body.appendChild(btn);
}

function createMangaReaderOverlay(imgs) {
    // Create the main overlay container
    const overlay = document.createElement('div');
    overlay.id = 'manga-reader-overlay';
    
    // Create styles dynamically
	var imgUrls = imgs || detectMangaPageAndGetImageSrcs();
    const style = document.createElement('style');
    style.textContent = `
        #manga-reader-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-color: rgba(0, 0, 0, 0.9);
            z-index: 999999;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            font-family: 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
            opacity: 0;
            animation: fadeIn 0.3s ease-out forwards;
        }
        
        @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        
        .manga-reader-container {
            width: 90%;
            height: 90%;
            background-color: #1a1a1a;
            border-radius: 8px;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            transform: scale(0.95);
            animation: scaleUp 0.3s ease-out 0.1s forwards;
        }
        
        @keyframes scaleUp {
            from { transform: scale(0.95); }
            to { transform: scale(1); }
        }
        
        .manga-reader-header {
            background-color: #252525;
            padding: 12px 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #333;
        }
        
        .manga-reader-title {
            color: #f0f0f0;
            font-size: 16px;
            font-weight: 600;
            margin: 0;
        }
        
        .manga-reader-close {
            background-color: #e63946;
            color: white;
            border: none;
            border-radius: 4px;
            padding: 6px 12px;
            font-size: 14px;
            cursor: pointer;
            transition: all 0.2s ease;
        }
        
        .manga-reader-close:hover {
            background-color: #d62839;
            transform: translateY(-1px);
        }
        
        .manga-reader-close:active {
            transform: translateY(0);
        }
        
        .manga-reader-content {
            flex: 1;
            overflow-y: auto;
            padding: 20px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
        }
        
        .manga-page {
            max-width: 100%;
            height: auto;
            border-radius: 4px;
            box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
            opacity: 0;
            transform: translateY(10px);
            animation: fadeInUp 0.4s ease-out forwards;
        }
        
        @keyframes fadeInUp {
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }
        
        /* Custom scrollbar */
        .manga-reader-content::-webkit-scrollbar {
            width: 8px;
        }
        
        .manga-reader-content::-webkit-scrollbar-track {
            background: #252525;
        }
        
        .manga-reader-content::-webkit-scrollbar-thumb {
            background-color: #444;
            border-radius: 4px;
        }
        
        .manga-reader-content::-webkit-scrollbar-thumb:hover {
            background-color: #555;
        }
		.language-selector-container {
			display: flex;
			gap: 10px;
		}
		select {
			background-color: #333;
			color: #f0f0f0;
			border: 1px solid #444;
			border-radius: 4px;
			padding: 6px 10px;
			font-size: 14px;
			cursor: pointer;
		}
		select:hover {
			background-color: #444;
			border-color: #555;
		}
		select:focus {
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
		<option value="korea">Tiếng Việt</option>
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
    closeButton.addEventListener('click', () => {
        overlay.style.animation = 'fadeIn 0.3s ease-out reverse forwards';
        setTimeout(() => {
            document.body.removeChild(overlay);
        }, 300);
    });
    
    header.appendChild(title);
    header.appendChild(closeButton);
    
    // Create the content area
    const content = document.createElement('div');
    content.className = 'manga-reader-content';
    
    content.innerHTML = `<iframe class="stv-translator" src="https://sangtacviet.app/comictranslator.php?isolated=true&langhint=auto" style="width:100%;height:100%;border:none;"></iframe>`;
    const frame = content.querySelector("iframe");
	frame.addEventListener("load", function() {
		frame.contentWindow.postMessage({ type: "setOriginalLanguage", originalLanguage: originalLanguageSelector.value }, "*");
		frame.contentWindow.postMessage({ type: "setTargetLanguage", targetLanguage: targetLanguageSelector.value }, "*");
		frame.contentWindow.postMessage({ type: "setComicImgUrls", data: imgUrls }, "*");
	});
	frame.reload = function() {
		frame.src = frame.src; // Reload the iframe
	}

	const saveUserSetting = (id, value) => {
		chrome.storage.sync.set({ [id]: value }, () => {
			console.log(`User setting ${id} saved:`, value);
		});
	}
	originalLanguageSelector.addEventListener('change', function() {
		frame.contentWindow.postMessage({
			type: "setOriginalLanguage",
			originalLanguage: originalLanguageSelector.value
		}, "*");
		saveUserSetting('comicOriginalLanguage', this.value);
	});

	targetLanguageSelector.addEventListener('change', function() {
		frame.contentWindow.postMessage({
			type: "setTargetLanguage",
			targetLanguage: this.value
		}, "*");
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
			frame.contentWindow.postMessage({
				type: "setPageWidth",
				pageWidth: width
			}, "*");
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
				console.log(`Loaded user setting for ${id}:`, newValue);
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
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            closeButton.click();
        }
    });
}

window.addEventListener('load', () => {
    setTimeout(() => { // Give a little extra time for JS layout changes or lazy loads
		var srcs = detectMangaPageAndGetImageSrcs();
        if (srcs) {
            console.log("This page likely contains manga!");
            // Add a class to the body, or send a message, etc.
            document.body.classList.add('manga-detected');
			console.log(srcs);
			showComicBtn();
        } else {
            console.log("This page does not seem to be manga.");
        }
    }, 4000); // Adjust delay as needed
});

