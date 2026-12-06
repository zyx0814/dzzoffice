(function () {
    var box = document.getElementById('hsearch');
    var field = document.getElementById('hsearchField');
    var input = document.getElementById('searchval');
    if (!box || !field || !input) return;

    var hash = location.hash || '';
    if (hash.indexOf('searchFile') < 0) return;

    var m = hash.match(/[?&]searchtype=([\s\S]*)$/);
    if (!m) return;

    var qs = m[1];
    try { qs = decodeURIComponent(qs); } catch (e) { }

    var km = qs.match(/(?:^|&)keywords=([^&]*)/);
    var kw = km ? km[1] : '';
    if (kw) {
        try { kw = decodeURIComponent(kw); } catch (e2) { }
    }

    /* 有关键词或任一个筛选条件，都要在首帧就把清空按钮显示出来 */
    var hasCond = /(?:^|&)(type|fid|uid|flagval|after|before)=/.test(qs);
    if (!kw && !hasCond) return;

    if (kw) input.value = kw;

    var clear = document.getElementById('emptysearchcondition');
    if (clear) clear.style.display = 'inline-flex';
})();

var searchjson = {
    'after': 0,
    'before': 0,
    'owner': 0,
    'type': 0,
    'position': [],
    'keywords': '',
    'uid': 0,
    'fid': [],
    'flag': [],
    'flagval': []
};

var hsearch = {
    panel: null,
    recent: [],
    recentLoaded: false,
    lastQuery: '',
    lastApplied: false,
    ownerNames: '',
    activeIndex: -1,
    prevHash: '',
    curHash: '',
    openOnFocus: false,
    posLoaded: false,
    posLoading: false,
    recentLoading: false,
    recentDirty: false,
    recentKey: 'dzz_hsearch_recent',
    recentMax: 10
};

/* 人员选择器：select2 会自己生成一个容器，必须跟着一起显隐 */
function hsearchPersonShow(show) {
    $('#id_label_multiples').toggle(show);
    $('#id_label_multiples').next('.select2-container').toggle(show);
}

function unique(arr) {
    var res = [], json = {};
    for (var i = 0; i < arr.length; i++) {
        if (arr[i] === '' || arr[i] === null || arr[i] === undefined) continue;
        if (!json[arr[i]]) { json[arr[i]] = 1; res.push(arr[i]); }
    }
    return res;
}

function hsearchIsEmpty(v) {
    if (v === 0 || v === '' || v === null || v === undefined || v === false) return true;
    if (Object.prototype.toString.call(v) === '[object Array]' && v.length === 0) return true;
    return false;
}

function hsearchToStrArr(v) {
    if (hsearchIsEmpty(v)) return [];
    if (Object.prototype.toString.call(v) === '[object Array]') return v;
    return String(v).split(',');
}

function getRecentDate(num) {
    var now = new Date();
    num = parseInt(num, 10) || 0;
    if (num !== 0) now.setDate(now.getDate() + num);
    var y = now.getFullYear();
    var m = (now.getMonth() + 1) < 10 ? '0' + (now.getMonth() + 1) : (now.getMonth() + 1);
    var d = now.getDate() < 10 ? '0' + now.getDate() : now.getDate();
    return y + '-' + m + '-' + d;
}

function hsearchDateAdd(dateStr, days) {
    if (!dateStr) return '';
    var t = new Date(String(dateStr).replace(/-/g, '/'));
    if (isNaN(t.getTime())) return dateStr;
    t.setDate(t.getDate() + days);
    var y = t.getFullYear();
    var m = (t.getMonth() + 1) < 10 ? '0' + (t.getMonth() + 1) : (t.getMonth() + 1);
    var d = t.getDate() < 10 ? '0' + t.getDate() : t.getDate();
    return y + '-' + m + '-' + d;
}

function getRecentNum(dateStr) {
    if (!dateStr) return 1;
    var t = new Date(String(dateStr).replace(/-/g, '/')).getTime();
    if (isNaN(t)) return 1;
    var today = new Date(getRecentDate(0).replace(/-/g, '/')).getTime();
    var d = Math.round((today - t) / 86400000);
    if (d === 0) return 1;
    return parseInt('-' + d, 10);
}

function hsearchTypeLabel(val) {
    var map = {
        'image': i18n['image'], 'pdf': 'PDF', 'document': i18n['doc'],
        'excel': i18n['excel'], 'ppt': i18n['ppt'], 'video': i18n['video'], 'folder': i18n['folder']
    };
    return map[val] ? map[val] : val;
}

function hsearchDateLabel() {
    var a = hsearchIsEmpty(searchjson.after) ? '' : String(searchjson.after);
    var b = hsearchIsEmpty(searchjson.before) ? '' : String(searchjson.before);
    if (a && !b) {
        var num = getRecentNum(a);
        if (num === 1) return i18n['today'];
        if (num === -1) return i18n['yesterday'];
        if (num === -7) return i18n['last7'];
        if (num === -30) return i18n['last30'];
        if (num === -90) return i18n['last90'];
        return a + ' 起';
    }
    if (!a && b) return '至 ' + b;
    return a + ' → ' + b;
}

function hsearchChips() {
    var arr = [];
    if (!hsearchIsEmpty(searchjson.type)) {
        arr.push({ key: 'type', val: String(searchjson.type), label: hsearchTypeLabel(searchjson.type) });
    }
    if (!hsearchIsEmpty(searchjson.after) || !hsearchIsEmpty(searchjson.before)) {
        arr.push({ key: 'date', val: '', label: hsearchDateLabel() });
    }
    if (!hsearchIsEmpty(searchjson.uid)) {
        var u = String(searchjson.uid);
        var label = (u === 'self') ? i18n['mine'] : ((u === 'noself') ? i18n['notmine'] : (hsearch.ownerNames || i18n['person']));
        arr.push({ key: 'owner', val: u, label: label });
    }
    var fids = hsearchToStrArr(searchjson.fid);
    for (var i = 0; i < fids.length; i++) {
        arr.push({ key: 'fid', val: fids[i], label: $('#hsearchPos option[value="' + fids[i] + '"]').text() });
    }
    var flags = hsearchToStrArr(searchjson.flagval);
    for (var j = 0; j < flags.length; j++) {
        arr.push({ key: 'flagval', val: flags[j], label: (flags[j] === 'isstarred' ? i18n['starred'] : i18n['recycle']) });
    }
    return arr;
}

function hsearchRenderChips() {
    var arr = hsearchChips();
    var hasText = !!$.trim($('#searchval').val() || '');

    $('#hsearchFilterBtn').toggleClass('is-active', arr.length > 0);

    var countNode = $('#hsearchCount');
    if (String(arr.length) !== countNode.text()) {
        countNode.text(arr.length).addClass('is-bump');
        clearTimeout(hsearch.bumpTimer);
        hsearch.bumpTimer = setTimeout(function () { countNode.removeClass('is-bump'); }, 180);
    }
    $('#hsearchFpTip').html(arr.length ? i18n['selected_count'].replace('{n}', '<span class="text-primary">' + arr.length + '</span>') : '');
    /* 只有真的要搜点什么才显示：有关键词、或已选条件；空着不显示，避免占位 */
    $('#emptysearchcondition').toggle(hasText || arr.length > 0);
}

/* 取消搜索：清空条件，回到进入搜索前的目录 */
function hsearchCancelSearch() {
    var back = hsearch.prevHash;

    resetting_condition();
    $('#searchval').val('');

    if (back && back.indexOf('searchFile') < 0) {
        location.hash = back;
    } else {
        var recent = document.querySelector('.document-data[data-hash="recent"]');
        if (recent) { recent.click(); }
    }
    hsearchRenderChips();
    hsearchClosePanel();
}

/* ---------- 面板 → searchjson ---------- */
function hsearchReadPanel() {
    var type = $('#hsearchType').val();
    if (type === '__ext') {
        var ext = $.trim($('#hsearchExt').val() || '');
        searchjson.type = /^[a-z0-9]+(\,[a-z0-9]+)*$/i.test(ext) ? ext : 0;
    } else {
        searchjson.type = type || 0;
    }

    var posVal = $('#hsearchPos').val();
    if (posVal) {
        searchjson.fid = [String(posVal)];
        searchjson.position = [$('#hsearchPos option:selected').text()];
    } else {
        searchjson.fid = [];
        searchjson.position = [];
    }

    var ov = $('#hsearchOwner').val();
    if (ov === 'self' || ov === 'noself') {
        searchjson.uid = ov;
        searchjson.owner = '';
    } else if (ov === '__person') {
        var ids = $('#id_label_multiples').val() || [];
        searchjson.uid = ids.length ? ids.join(',') : 0;
        searchjson.owner = hsearch.ownerNames;
    } else {
        searchjson.uid = 0;
        searchjson.owner = '';
    }

    var dv = $('#hsearchDate').val();
    if (dv === '') {
        searchjson.after = 0;
        searchjson.before = 0;
    } else if (dv === 'custom') {
        var s = $.trim($('#selectStart').val() || '');
        var e = $.trim($('#selectEnd').val() || '');
        searchjson.after = s || 0;
        searchjson.before = e ? hsearchDateAdd(e, 1) : 0;
    } else {
        var num = parseInt(dv, 10);
        searchjson.after = getRecentDate(num === 1 ? 0 : num);
        searchjson.before = (num === -1) ? getRecentDate(0) : 0;
    }

    var flags = [];
    if ($('#hsearchFlagStar').prop('checked')) flags.push('isstarred');
    if ($('#hsearchFlagDel').prop('checked')) flags.push('isdelete');
    searchjson.flagval = flags;
    searchjson.flag = [];
    for (var i = 0; i < flags.length; i++) {
        searchjson.flag.push(flags[i] === 'isstarred' ? i18n['starred'] : i18n['recycle']);
    }
}

/* ---------- searchjson → 面板 ---------- */
function hsearchSyncPanel() {
    var type = hsearchIsEmpty(searchjson.type) ? '' : String(searchjson.type);
    var presets = ['image', 'pdf', 'document', 'excel', 'ppt', 'video', 'folder'];
    if (!type) {
        $('#hsearchType').val('');
        $('#hsearchExt').val('').hide();
    } else if ($.inArray(type, presets) > -1) {
        $('#hsearchType').val(type);
        $('#hsearchExt').val('').hide();
    } else {
        $('#hsearchType').val('__ext');
        $('#hsearchExt').val(type).show();
    }

    var fids = hsearchToStrArr(searchjson.fid);
    if (fids.length) {
        var fid = String(fids[0]);
        if ($('#hsearchPos option[value="' + fid + '"]').length === 0) {
            var pname = (searchjson.position && searchjson.position[0]) ? searchjson.position[0] : fid;
            $('#hsearchPos').append('<option value="' + fid + '"></option>');
            $('#hsearchPos option[value="' + fid + '"]').text(pname);
        }
        $('#hsearchPos').val(fid);
    } else {
        $('#hsearchPos').val('');
    }

    var uid = (hsearchIsEmpty(searchjson.uid) || String(searchjson.uid) === '0') ? '' : String(searchjson.uid);
    if (uid === 'self' || uid === 'noself') {
        $('#hsearchOwner').val(uid);
        hsearchPersonShow(false);
    } else if (uid) {
        $('#hsearchOwner').val('__person');
        hsearchPersonShow(true);
    } else {
        $('#hsearchOwner').val('');
        hsearchPersonShow(false);
    }

    var a = hsearchIsEmpty(searchjson.after) ? '' : String(searchjson.after);
    var b = hsearchIsEmpty(searchjson.before) ? '' : String(searchjson.before);
    if (!a && !b) {
        $('#hsearchDate').val('');
        $('#hsearchRange').hide();
    } else {
        var num = a ? getRecentNum(a) : null;
        var isPreset = (num === 1 || num === -1 || num === -7 || num === -30 || num === -90);
        var beforeMatch = !b || (num === -1 && b === getRecentDate(0));
        if (isPreset && beforeMatch) {
            $('#hsearchDate').val(String(num));
            $('#hsearchRange').hide();
        } else {
            $('#hsearchDate').val('custom');
            $('#hsearchRange').show();
            $('#selectStart').val(a);
            $('#selectEnd').val(b ? hsearchDateAdd(b, -1) : '');
        }
    }

    var flags = hsearchToStrArr(searchjson.flagval);
    $('#hsearchFlagStar').prop('checked', $.inArray('isstarred', flags) > -1);
    $('#hsearchFlagDel').prop('checked', $.inArray('isdelete', flags) > -1);
}

/* ---------- 提交搜索 ---------- */
function searchvalbuild() {
    var out = { after: 0, before: 0, type: 0, keywords: 0, uid: 0, fid: 0, flagval: 0 };
    for (var o in out) {
        if (!hsearchIsEmpty(searchjson[o])) out[o] = searchjson[o];
    }
    return out;
}

/* ---------- 关键词 ---------- */
function hsearchNormalizeKeywords(str) {
    str = $.trim(String(str || ''));
    if (!str) return '';
    str = str.replace(/，/g, ',');
    var parts = str.split(',');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
        var p = $.trim(parts[i]);
        if (p) out.push(p);
    }
    return out.join(',');
}

function hsearchBuildQueryString() {
    searchjson.keywords = hsearchNormalizeKeywords($('#searchval').val());
    var cond = searchvalbuild();
    var parts = [];
    for (var o in cond) {
        var v = cond[o];
        if (hsearchIsEmpty(v)) continue;
        var s = (Object.prototype.toString.call(v) === '[object Array]') ? v.join(',') : String(v);
        if (!s) continue;
        parts.push(o + '=' + s);
    }
    return parts.join('&');
}

function execute_search() {
    searchjson.keywords = hsearchNormalizeKeywords($('#searchval').val());
    /* 回写到输入框，让用户看到实际生效的形式 */
    if ($('#searchval').val() !== searchjson.keywords) $('#searchval').val(searchjson.keywords);
    hsearchReadPanel();

    var qs = hsearchBuildQueryString();
    if (!qs) {
        showmessage(i18n['need_condition'], 'error', 2500, 1);
        return false;
    }

    hsearchClosePanel();
    hsearch.lastQuery = qs;
    hsearch.lastApplied = true;

    /* 记住进入搜索前的目录，供「取消」回退 */
    if (location.hash && location.hash.indexOf('searchFile') < 0) hsearch.prevHash = location.hash;

    location.hash = '#searchFile&sid=search&searchtype=' + encodeURIComponent(qs);

    /* hash 已经变了，这里立刻重画一次，进入搜索态的外观不用等事件回调 */
    hsearchRenderChips();
    return false;
}

/* ---------- 重置 ---------- */
function resetting_condition() {
    searchjson = {
        'after': 0, 'before': 0, 'owner': 0, 'type': 0, 'position': [],
        'keywords': '', 'uid': 0, 'fid': [], 'flag': [], 'flagval': []
    };
    window.searchjson = searchjson;
    hsearch.ownerNames = '';
    hsearch.lastQuery = '';
    hsearch.lastApplied = false;

    $('#searchval').val('');
    $('#hsearchExt').val('').hide();
    $('#selectStart, #selectEnd').val('');
    $('#hsearchType, #hsearchPos, #hsearchOwner, #hsearchDate').val('');
    $('#hsearchRange').hide();
    $('#hsearchFlagStar, #hsearchFlagDel').prop('checked', false);
    if ($('#id_label_multiples').data('select2')) {
        $('#id_label_multiples').val(null).trigger('change');
    }
    hsearchPersonShow(false);
    hsearchRenderChips();
}

/* ---------- 从地址栏还原 ---------- */
function hsearchHashQuery() {
    var h = location.hash || '';
    if (h.indexOf('searchFile') < 0) return '';
    var m = h.match(/[?&]searchtype=([\s\S]*)$/);
    if (!m) return '';
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
}

function hsearchSyncFromHash() {
    var qs = hsearchHashQuery();
    if (!qs) return false;
    if (qs === hsearch.lastQuery && hsearch.lastApplied) return false;
    setSearchval(qs);
    return true;
}

function setSearchval(searchval) {
    var str = String(searchval || '');
    if (str === hsearch.lastQuery && hsearch.lastApplied) return false;
    hsearch.lastQuery = str;
    hsearch.lastApplied = true;

    if (!str || $.trim(str) === '') {
        resetting_condition();
        return false;
    }

    searchjson.position = [];
    searchjson.fid = [];
    searchjson.flag = [];
    searchjson.flagval = [];
    searchjson.owner = '';

    var keys = ['position', 'fid', 'flagval', 'uid'];
    var arr = str.split('&');
    for (var i = 0; i < arr.length; i++) {
        if (!arr[i]) continue;
        var kv = arr[i].split('=');
        var k = kv[0];
        var v = kv.length > 1 ? decodeURIComponent(kv.slice(1).join('=')) : '';
        if ($.inArray(k, keys) > -1) searchjson[k] = unique(v.split(','));
        else searchjson[k] = v;
    }

    var kw = searchjson.keywords;
    $('#searchval').val((kw && kw !== '0') ? kw : '');

    var uids = hsearchToStrArr(searchjson.uid);
    var numIds = [], nameIds = [];
    for (var u = 0; u < uids.length; u++) {
        if (/^\d+$/.test(uids[u]) || uids[u] === 'self' || uids[u] === 'noself') numIds.push(uids[u]);
        else nameIds.push(uids[u]);
    }
    searchjson.uid = numIds.length ? numIds.join(',') : 0;
    hsearch.ownerNames = nameIds.join(',');

    hsearchSyncPanel();
    hsearchRenderChips();

    /* 位置名、人员名需要后端补全（后端从查询参数取值，所以参数拼在 url 上） */
    var fids = hsearchToStrArr(searchjson.fid);
    var url = _explorer.appUrl + '&op=searchFile&do=getsearchval';
    var uidStr = String(searchjson.uid || '');
    var needUser = /^\d+(,\d+)*$/.test(uidStr);
    if (needUser) url += '&uid=' + uidStr;
    if (fids.length) url += '&fid=' + encodeURIComponent(fids.join(','));
    if (!needUser && !fids.length) return false;

    $.post(url, {}, function (data) {
        if (data.folder && data.folder.length) {
            searchjson.position = [];
            for (var i = 0; i < data.folder.length; i++) {
                var pname = data.folder[i];
                var fv = String(fids[i] || fids[0] || '');
                searchjson.position.push(pname);
                if (fv && $('#hsearchPos option[value="' + fv + '"]').length === 0) {
                    $('#hsearchPos').append('<option value="' + fv + '"></option>');
                }
                if (fv) $('#hsearchPos option[value="' + fv + '"]').text(pname);
            }
            if (fids.length) $('#hsearchPos').val(String(fids[0]));
        }
        if (data.user) {
            var names = [];
            hsearch.ownerNames = '';
            $('#id_label_multiples').val(null).trigger('change');
            for (var id in data.user) {
                if (!data.user.hasOwnProperty(id)) continue;
                names.push(data.user[id]);
                $('#id_label_multiples').append('<option selected value="' + id + '">' + data.user[id] + '</option>');
            }
            hsearch.ownerNames = names.join(',');
            $('#id_label_multiples').trigger('change');
        }
        hsearchRenderChips();
    }, 'json');
    return false;
}

/* 最近搜索：首次打开输入条面板时才向服务端拉一次，首屏不请求 */
function hsearchLoadRecent() {
    if (hsearch.recentLoaded || hsearch.recentLoading) return;
    hsearch.recentLoading = true;
    $.post(MOD_URL + '&op=search_condition&do=getrecentsearch', {}, function (data) {
        hsearch.recentLoading = false;
        /* 本地刚写过就不覆盖，避免把新提交的那条盖掉 */
        if (data && data.items && !hsearch.recentDirty) {
            hsearch.recent = data.items;
        }
        /* 服务端没有记录时退回本地缓存，别让已存的搜索凭空消失 */
        if (!hsearch.recent.length) {
            try {
                var cached = JSON.parse(window.localStorage.getItem(hsearch.recentKey) || '[]');
                if (cached && cached.length) hsearch.recent = cached;
            } catch (e2) { }
        }
        hsearch.recentLoaded = true;
        /* 数据回来时面板可能已经开着，重画一次 */
        if (hsearch.panel === 'suggest') hsearchRenderRecent();
    }, 'json');
}

function hsearchGetRecent() {
    if (hsearch.recentLoaded) return hsearch.recent;
    var raw = window.localStorage.getItem(hsearch.recentKey);
    var arr = raw ? JSON.parse(raw) : [];
    return Object.prototype.toString.call(arr) === '[object Array]' ? arr : [];
}

/* mode=merge：前端只提交本次一条，服务端读取旧记录后合并；
   mode=replace：删除一条或清空时整表覆盖。 */
function hsearchSaveRecent(arr, mode, postList) {
    mode = mode || 'replace';
    hsearch.recent = arr;
    hsearch.recentLoaded = true;
    hsearch.recentDirty = (mode !== 'replace');
    try { window.localStorage.setItem(hsearch.recentKey, JSON.stringify(arr)); } catch (e) {}
    $.post(MOD_URL + '&op=search_condition&do=saverecentsearch&mode=' + mode,
        { 'items': JSON.stringify(postList || arr) },
        function (data) {
            if (data && data.items) {
                hsearch.recent = data.items;
                try { window.localStorage.setItem(hsearch.recentKey, JSON.stringify(data.items)); } catch (e) {}
                if (hsearch.panel === 'suggest') hsearchRenderRecent();
            }
        }, 'json');
}

function hsearchAddRecent(cond) {
    if (!cond || !cond.s) return;
    var arr = hsearchGetRecent();
    var out = [cond];
    for (var i = 0; i < arr.length && out.length < hsearch.recentMax; i++) {
        if (arr[i].s !== cond.s) out.push(arr[i]);
    }
    hsearchSaveRecent(out, 'merge', [cond]);
}

/* 取 qs 里某个键的值，qs 形如 keywords=日报&type=excel */
function hsearchQueryValue(qs, key) {
    var arr = String(qs || '').split('&');
    for (var i = 0; i < arr.length; i++) {
        var kv = arr[i].split('=');
        if (kv[0] !== key) continue;
        var v = kv.slice(1).join('=');
        try { return decodeURIComponent(v); } catch (e) { return v; }
    }
    return '';
}

/* 相对时间戳（-7、1 这类）翻成「今天 / 最近 7 天」，其余原样 */
function hsearchRecentDateWord(v) {
    var num = getRecentNum(v);
    if (num === 1) return i18n['today'];
    if (num === -1) return i18n['yesterday'];
    if (num === -7) return i18n['last7'];
    if (num === -30) return i18n['last30'];
    if (num === -90) return i18n['last90'];
    return v;
}

function hsearchLabelFromQuery(qs) {
    var parts = [];

    var kw = hsearchQueryValue(qs, 'keywords');
    if (kw) parts.push(kw);

    var type = hsearchQueryValue(qs, 'type');
    if (type) parts.push(hsearchTypeLabel(type));

    var uid = hsearchQueryValue(qs, 'uid');
    if (uid === 'self') parts.push(i18n['mine']);
    else if (uid === 'noself') parts.push(i18n['notmine']);
    else if (uid) parts.push(i18n['person']);

    var fid = hsearchQueryValue(qs, 'fid');
    if (fid) {
        var fids = fid.split(','), names = [];
        for (var i = 0; i < fids.length; i++) {
            var t = $.trim($('#hsearchPos option[value="' + fids[i] + '"]').text());
            names.push(t || i18n['position']);
        }
        parts.push(names.join('/'));
    }

    var flag = hsearchQueryValue(qs, 'flagval');
    if (flag) {
        var fa = flag.split(',');
        for (var j = 0; j < fa.length; j++) {
            if (fa[j] === 'isstarred') parts.push(i18n['starred']);
            else if (fa[j] === 'isdelete') parts.push(i18n['recycle']);
        }
    }

    var after = hsearchQueryValue(qs, 'after');
    var before = hsearchQueryValue(qs, 'before');
    if (after && before) parts.push(hsearchRecentDateWord(after) + ' ~ ' + hsearchRecentDateWord(before));
    else if (after) parts.push(hsearchRecentDateWord(after));
    else if (before) parts.push('~ ' + hsearchRecentDateWord(before));

    return parts.join(' · ');
}

function hsearchSaveRecentByHash(hash) {
    if (!hash || hash.indexOf('searchFile') < 0) return;
    var m = hash.match(/[?&]searchtype=([\s\S]*)$/);
    if (!m) return;
    var qs;
    try { qs = decodeURIComponent(m[1]); } catch (e) { qs = m[1]; }
    if (!qs) return;
    var kw = hsearchQueryValue(qs, 'keywords');
    hsearchAddRecent({ s: qs, q: kw, label: hsearchLabelFromQuery(qs) || qs });
}

function hsearchRenderRecent() {
    var recentBox = $('#hsearchRecent');
    var arr = hsearchGetRecent();
    hsearch.activeIndex = -1;

    if (!arr.length) {
        recentBox.html('<div class="hsearch-empty text-muted">' +
            '<p>' + i18n['no_recent'] + '</p></div>');
        $('#hsearchClearRecent').hide();
        return;
    }
    $('#hsearchClearRecent').show();

    var html = '';
    for (var i = 0; i < arr.length; i++) {
        html += '<span class="hsearch-recent-item dcolor" data-index="' + i + '" data-s="' + $('<i>').text(arr[i].s).html() + '">' +
            '<i class="mdi mdi-history text-muted"></i>' +
            '<span>' + $('<i>').text(arr[i].label || arr[i].q).html() + '</span>' +
            '<i class="mdi mdi-close hsearch-recent-x" title="' + i18n['clear'] + '"></i></span>';
    }
    recentBox.html(html);
}

/* ---------- 面板控制 ---------- */
function hsearchInSearchState() {
    return /#searchFile/.test(location.hash || '');
}

function hsearchOpenPanel(which) {
    hsearch.panel = which;
    $('#hsearchSuggest').toggleClass('is-open', which === 'suggest');
    $('#hsearchFilter').toggleClass('is-open', which === 'filter');
    $('#hsearchField').addClass('is-open');
    $('#hsearchFilterBtn').attr('aria-expanded', which === 'filter' ? 'true' : 'false');
    if (which === 'suggest') {
        /* 先用本地缓存的最近搜索画一版，再向服务端拉最新的 */
        hsearchLoadRecent();
        hsearchRenderRecent();
    }
    /* 位置下拉只在第一次打开筛选面板时拉取 */
    if (which === 'filter') hsearchLoadPositions();
}

/* 位置下拉数据：懒加载，加载一次即可 */
function hsearchLoadPositions() {
    if (hsearch.posLoaded || hsearch.posLoading) return;
    hsearch.posLoading = true;
    $.post(MOD_URL + '&op=search_condition&requestfile=1', {}, function (data) {
        hsearch.posLoading = false;
        hsearch.posLoaded = true;
        var html = '<option value="">' + i18n['unlimited'] + '</option>';
        if (data && data.length) {
            for (var i = 0; i < data.length; i++) {
                html += '<option value="' + data[i].pfid + '">' + $('<i>').text(data[i].pname).html() + '</option>';
            }
        }
        $('#hsearchPos').html(html);
        /* 数据回来后再按当前条件把位置补上 */
        hsearchSyncPanel();
    }, 'json');
}

function hsearchClosePanel() {
    hsearch.panel = null;
    hsearch.activeIndex = -1;
    $('#hsearchSuggest, #hsearchFilter').removeClass('is-open');
    $('#hsearchField').removeClass('is-open');
    $('#hsearchFilterBtn').attr('aria-expanded', 'false');
    if($('.header-mask-modal')) {
        $('.header-mask-modal').click();
    }
}

function dropdown_off() {
    $(document).off('mousedown.hsearch').on('mousedown.hsearch', function (e) {
        if ($(e.target).closest('#hsearch').length < 1 &&
            $(e.target).closest('.datepicker,.select2-container').length < 1) {
            hsearchClosePanel();
        }
    });
}

/* ---------- 初始化 ---------- */
$(function () {
    $('.input-daterange').datepicker({
        format: 'yyyy-mm-dd',
        autoclose: true,
        todayHighlight: true,
        clearBtn: true,
        language: 'zh_CN',
        todayBtn: "linked",
        calendarWeeks: true
    });

    /* 特定的人 */
    $('#id_label_multiples').select2({
        placeholder: i18n['person'],
        separator: ",",
        multiple: true,
        width: '100%',
        ajax: {
            url: MOD_URL + '&op=search_condition&do=getuser',
            dataType: 'json',
            delay: 250,
            data: function (params) {
                return { q: params.term, page: params.page || 1 };
            },
            processResults: function (data, page) {
                var more = ((page || 1) * 30) < data.total_count;
                return { results: data.items, pagination: { more: more } };
            }
        }
    }).on('change', function () {
        var names = [];
        var sel = $(this).select2('data');
        for (var i = 0; i < sel.length; i++) names.push(sel[i].text);
        hsearch.ownerNames = names.join(',');
        hsearchReadPanel();
        hsearchRenderChips();
    });
    hsearchPersonShow(false);

    $('#hsearchField').on('mousedown', function (e) {
        if ($(e.target).closest('button').length) return;
        hsearch.openOnFocus = true;
        if (hsearch.panel !== 'suggest') hsearchOpenPanel('suggest');
        $('#searchval').trigger('focus');
    });

    $('#searchval').on('focus', function () {
        if (!hsearch.openOnFocus) {
            $('#hsearchField').addClass('is-open');
            return;
        }
        hsearch.openOnFocus = false;
        $('#hsearchField').addClass('is-open');
        if (hsearch.panel !== 'filter') hsearchOpenPanel('suggest');
    });

    $('#searchval').on('input', function () {
        hsearchRenderChips();
        if (hsearch.panel === 'suggest') hsearchRenderRecent();
    });

    $('#searchval').on('keydown', function (e) {
        var items = $('#hsearchRecent .hsearch-recent-item');
        if (e.which === 13) {
            e.preventDefault();
            if (hsearch.activeIndex > -1 && items.eq(hsearch.activeIndex).length) items.eq(hsearch.activeIndex).trigger('click');
            else execute_search();
            return;
        }
        if (e.which === 27) { hsearchClosePanel(); $(this).blur(); return; }
        if (e.which === 40 || e.which === 38) {
            if (!items.length && e.which === 40 && hsearch.panel !== 'suggest') {
                hsearchOpenPanel('suggest');
                items = $('#hsearchRecent .hsearch-recent-item');
            }
            if (!items.length) return;
            e.preventDefault();
            hsearch.activeIndex += (e.which === 40 ? 1 : -1);
            if (hsearch.activeIndex < 0) hsearch.activeIndex = items.length - 1;
            if (hsearch.activeIndex >= items.length) hsearch.activeIndex = 0;
            items.removeClass('is-active');
            items.eq(hsearch.activeIndex).addClass('is-active');
        }
    });

    /* 清除搜索 */
    $('#emptysearchcondition').on('click', function (e) {
        e.stopPropagation();
        if (hsearchInSearchState()) {
            hsearchCancelSearch();
            return;
        }
        resetting_condition();
        var recentNode = $('.document-data[data-hash="recent"]');
        if (recentNode.length) recentNode.trigger('click');
        hsearch.openOnFocus = true;
        $('#searchval').trigger('focus');
    });

    /* 筛选按钮 */
    $('#hsearchFilterBtn').on('click', function (e) {
        e.stopPropagation();
        if (hsearch.panel === 'filter') {
            hsearchClosePanel();
        } else {
            hsearchSyncPanel();
            hsearchOpenPanel('filter');
        }
    });

    /* 面板控件 */
    $('#hsearchType').on('change', function () {
        var isExt = $(this).val() === '__ext';
        $('#hsearchExt').toggle(isExt);
        if (isExt) $('#hsearchExt').trigger('focus');
        hsearchReadPanel();
        hsearchRenderChips();
    });
    $('#hsearchExt').on('input change', function () {
        hsearchReadPanel();
        hsearchRenderChips();
    });
    $('#hsearchPos, #hsearchOwner, #hsearchFlagStar, #hsearchFlagDel').on('change', function () {
        if (this.id === 'hsearchOwner') {
            hsearchPersonShow($(this).val() === '__person');
        }
        hsearchReadPanel();
        hsearchRenderChips();
    });
    $('#hsearchDate').on('change', function () {
        var custom = $(this).val() === 'custom';
        $('#hsearchRange').toggle(custom);
        if (custom && !$('#selectStart').val() && !$('#selectEnd').val()) {
            $('#selectStart').val(getRecentDate(-7));
            $('#selectEnd').val(getRecentDate(0));
        }
        hsearchReadPanel();
        hsearchRenderChips();
    });
    $('#selectStart, #selectEnd').on('changeDate change', function () {
        searchjson.after = $.trim($('#selectStart').val() || '') || 0;
        var endVal = $.trim($('#selectEnd').val() || '');
        searchjson.before = endVal ? hsearchDateAdd(endVal, 1) : 0;
        hsearchRenderChips();
    });

    /* 最近搜索 */
    $('#hsearchRecent').on('click', '.hsearch-recent-item', function (e) {
        if ($(e.target).hasClass('hsearch-recent-x')) {
            e.stopPropagation();
            var arr = hsearchGetRecent().slice(0);
            arr.splice(parseInt($(this).attr('data-index'), 10), 1);
            hsearchSaveRecent(arr);
            hsearchRenderRecent();
            return;
        }
        hsearchClosePanel();
        location.hash = '#searchFile&sid=search&searchtype=' + encodeURIComponent($(this).attr('data-s'));
    });

    $('#hsearchClearRecent').on('click', function (e) {
        e.stopPropagation();
        hsearchSaveRecent([]);
        hsearchRenderRecent();
    });

    /* 面板底部 */
    $('#hsearchApply').on('click', function () { execute_search(); });
    $('#hsearchCancel').on('click', function () { hsearchClosePanel(); });
    $('#hsearchResetAll').on('click', function (e) {
        e.stopPropagation();
        var kw = $('#searchval').val();
        resetting_condition();
        $('#searchval').val(kw);
        hsearchRenderChips();
        hsearchOpenPanel('filter');
    });

    $(document).on('keydown.hsearch', function (e) {
        if (e.which !== 191 || e.ctrlKey || e.metaKey || e.altKey) return;
        var tag = (e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        e.preventDefault();
        hsearch.openOnFocus = true;
        $('#searchval').trigger('focus');
    });

    dropdown_off();
    hsearchRenderChips();
    hsearch.curHash = location.hash || '';
    hsearchSyncFromHash();

    $(window).on('hashchange.hsearch', function () {
        var now = location.hash || '';
        var changed = now !== hsearch.curHash;
        hsearch.curHash = now;
        /* 视图切换了，浮层一律收起，避免切回来还挂在下面 */
        hsearchClosePanel();
        hsearch.openOnFocus = false;
        hsearchSyncFromHash();
        /* 同一个搜索重复点按钮不会产生 hashchange，所以也不会重复写入最近搜索 */
        if (changed) hsearchSaveRecentByHash(now);
    });
});