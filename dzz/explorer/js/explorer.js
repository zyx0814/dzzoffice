/*
 * @copyright   Leyun internet Technology(Shanghai)Co.,Ltd
 * @license     http://www.dzzoffice.com/licenses/license.txt
 * @package     DzzOffice
 * @link        http://www.dzzoffice.com
 * @author      zyx(zyx@dzz.cc)
 */
var _explorer = {};
_explorer = function (json) {
	_explorer.space = json.space; //用户信息
    _explorer.myuid = json.myuid;
	_explorer.formhash = json.formhash; //FORMHASH
	_explorer.extopen = json.extopen || {}; //打开方式信息
	_explorer.sourcedata = json.sourcedata || []; //所有文件信息
	_explorer.infoPanelOpened = json.infoPanelOpened || 0;
	_explorer.infoRequest = 0;
	_explorer.deletefinally = json.deletefinally || 0;
	_explorer.cut = json.cut || {
		iscut: 0,
		icos: []
	};
};

_explorer.infoPanel_hide = 0; //标识右侧面板不能开启
_explorer.appUrl = MOD_URL;
_explorer.hash = '';
_explorer.bz = '';
_explorer.getConfig = function (url, callback) {
	$.getJSON(url + '&t=' + new Date().getTime(), function (json) {
		new _explorer(json);
		_explorer.hashHandler();
		_explorer.initEvents();
		_explorer.Scroll();
		if (typeof callback === "function") {
			callback(json);
		}
	}).fail(function (jqXHR, textStatus, errorThrown) {
		layer.alert(textStatus + ' ' + errorThrown, {skin:'lyear-skin-danger'});
	});
};
_explorer.initEvents = function () { //初始化页面事件
	//导入后端保存的最近搜索
	if (typeof hsearchLoadRecent === 'function') hsearchLoadRecent();
	if (_explorer.space && _explorer.space.attachextensions) {
		attachextensions = (_explorer.space.attachextensions.indexOf('|') != -1) ? _explorer.space.attachextensions.join('|') : _explorer.space.attachextensions;
		if (attachextensions) attachextensions = "(\.|\/)(" + (attachextensions.join('|')) + ")$";
		else attachextensions = "\.*$";
	}
	if (_explorer.space && _explorer.space.maxattachsize) {
		maxfileSize =  parseInt(_explorer.space.maxattachsize) > 0 ? parseInt(_explorer.space.maxattachsize) : null;
	}
	if (_explorer.space && _explorer.space.explorermyset && _explorer.space.explorermyset.ondup) {
		_upload.ondup =  parseInt(_explorer.space.explorermyset.ondup) > 0 ? '&ondup=' + parseInt(_explorer.space.explorermyset.ondup) : '';
	}
	if (_explorer.space && _explorer.space.limitConcurrentUploads) {
		_upload.limitConcurrentUploads =  _explorer.space.limitConcurrentUploads > 0 ? _explorer.space.limitConcurrentUploads : 3;
	}
	if (_explorer.space && _explorer.space.explorermyset && _explorer.space.explorermyset.iconview == 1 && Number(_explorer.space.iconview) > 0) {
		_filemanage.view = _explorer.space.iconview;
	}
	//hashchange事件
	$(window).on('hashchange', function () {
		_explorer.hashHandler();
	});
	$(window).on('resize', function () {
		_explorer.address_resize();
		_explorer.Scroll();
	});
	//左侧列表页事件
	$(document).off('click.document-data').on('click.document-data', '.document-data', function () {
		//var el=$(this);
		location.hash = jQuery(this).data('hash');
	});

	//右侧加载完成事件
	$(document).off('ajaxLoad.middleContent').on('ajaxLoad.middleContent', function () {
		_explorer.Scroll();
		_explorer.topNav_init();
		_explorer.address_resize();
	});
	_explorer.toggleRight();
	$(document).off('click.togglle').on('click.togglle', '.toggRight', function () {
		_explorer.infoPanelOpened = _explorer.infoPanelOpened ? 0 : 1;
		_explorer.toggleRight();
		_explorer.Scroll();
		if (_explorer.infoPanelOpened) {
			_filemanage && _filemanage.setInfoPanel();
		}
		$.post(_filemanage.saveurl + '&do=infopanelopen', {
			'infopanelopen': _explorer.infoPanelOpened
		});
		/*window.setTimeout(function () {
			_filemanage && _filemanage.SetMoreButton();
		}, 500);*/
	});
};
_explorer.toggleRight = function () {
	if (!_explorer.infoPanelOpened || _explorer.infoPanel_hide) {
		$('.middleconMenu').removeClass('m-right-300');
		$('.rightMenu').removeClass('is-block');
		$('.toggRight').parent('li').removeClass('background-toggle').find('.mdi').attr("data-original-title", "开启右侧信息");
	} else {
		$('.middleconMenu').addClass('m-right-300');
		$('.rightMenu').addClass('is-block');
		$('.toggRight').parent('li').addClass('background-toggle').find('.mdi').attr("data-original-title", "关闭右侧信息");
	}
};

_explorer.address_resize = function (dir) {
    var address = jQuery('.address-crumb');
    var cwidth = jQuery('.address-container').width() || 0;
    var leftArrowW = jQuery('.address-left-arrow').outerWidth(true) || 0;
    var rightArrowW = jQuery('.address-right-arrow').outerWidth(true) || 0;

    var safeStart = leftArrowW;
    var safeEnd = cwidth - rightArrowW;
    var viewW = safeEnd - safeStart;
    if (viewW < 60) viewW = 60;

    // 面包屑总内容宽度
    var awidth = 0;
    address.find('li').each(function () {
        awidth += jQuery(this).outerWidth(true);
    });

    var left = parseInt(address.css('left'), 10);
    if (isNaN(left)) {
        left = safeStart;
    }

    // 内容足够短：固定停靠在 safeStart，不滚动
    var isOverflow = awidth > viewW;
    var minLeft;
    if (!isOverflow) {
        left = safeStart;
        minLeft = safeStart;
    } else {
        // 溢出：最小 left（最靠右）
        minLeft = safeEnd - awidth;
        var speed = Math.min(viewW * 0.7, 180);
        if (dir === 'left') {
            left += speed;
        } else if (dir === 'right') {
            left -= speed;
        }
    }

    // 边界钳位
    var maxLeft = safeStart;
    left = Math.max(minLeft, Math.min(maxLeft, left));

    if (dir === 'left' || dir === 'right') {
        address.stop().animate({
            left: left,
            right: 'auto'
        }, 400, function(){
            _explorer.updateCrumbArrow(left, minLeft, maxLeft, isOverflow);
        });
    } else {
        address.css({
            left: left,
            right: 'auto'
        });
        _explorer.updateCrumbArrow(left, minLeft, maxLeft, isOverflow);
    }
};

// 更新左右箭头置灰状态
_explorer.updateCrumbArrow = function(left, minLeft, maxLeft, isOverflow){
    var $leftBtn = jQuery('.address-left-arrow');
    var $rightBtn = jQuery('.address-right-arrow');
    if(!isOverflow){
        // 没有溢出，两个箭头全部置灰
        $leftBtn.addClass('disabled');
        $rightBtn.addClass('disabled');
    }else{
        // 不能继续往左（已经到最左）
        if(left >= maxLeft){
            $leftBtn.addClass('disabled');
        }else{
            $leftBtn.removeClass('disabled');
        }
        // 不能继续往右（已经到最右）
        if(left <= minLeft){
            $rightBtn.addClass('disabled');
        }else{
            $rightBtn.removeClass('disabled');
        }
    }
};

//地址栏鼠标滚轮事件
jQuery('.address-crumb-box').off('mousewheel DOMMouseScroll').on('mousewheel DOMMouseScroll', function (e) {
    var evt = e.originalEvent || e;
    var delta = evt.wheelDelta || (-evt.detail * 40);

    if (delta < 0) {
        _explorer.address_resize('right');
    } else {
        _explorer.address_resize('left');
    }
    e.preventDefault();
});

_explorer.topNav_init = function () {
	/*页面地址栏相关事件*/
	$('.address-left-arrow').off('click.address-left-arrow').on('click.address-left-arrow', function () {
		if(jQuery(this).hasClass('disabled')) return;
		_explorer.address_resize('left');
		return false;
	});
	$(document).off('click.address-right-arrow').on('click.address-right-arrow', '.address-right-arrow', function () {
		if(jQuery(this).hasClass('disabled')) return;
		_explorer.address_resize('right');
		return false;
	});

	$(document).off('click.address-container').on('click.address-container', '.address-container', function () {
		$('.bordeInput').show().select();
		$(document).on('mousedown.bordeInput', function (e) {
			e = e ? e : window.event;
			var obj = e.srcElement ? e.srcElement : e.target;
			if (/input|textarea/i.test(obj.tagName)) {
				return true;
			}
			$('.bordeInput').trigger('blur');
			$(document).off('mousedown.bordeInput');
		});
	});
	$(document).off('blur.bordeInput').on('blur.bordeInput', '.bordeInput', function () {
		$('.bordeInput').hide();
	});
	//点击路径切栏切换位置
	$(document).off('click.routes').on('click.routes', '.address-container  .routes', function () {
		var path = '';
		var text = $(this).text();
		var textprefix = /[:：]/;
		var prefix = '';
		var textarr = [];
		if (textprefix.test(text)) {
			textarr = text.split(/[:：]/);
			prefix = textarr[0];
			text = textarr[1];
		}
		var hash = location.hash;
		if (hash.indexOf('cloud') != -1) {
			var bz = _explorer.getUrlParam(hash, 'bz');
			var li = $(this).closest('li');
			var siblings = li.prevAll();
			if (siblings.length === 0) {
				hash = '#cloud&bz='+bz;
			} else {
				siblings.not(':last').find('a').each(function () {
					path += $(this).text() + '/';
				});
				path += text;
				if (path.charAt(path.length - 1) !== '/') {
					path = path + '/';
				}
				path = path.substring(0, path.length - 1);
				hash = '#cloud&bz='+bz+'&path=' +bz+path;
			}
			location.hash = hash;
			return false;
		}

		$(this).closest('li').prevAll().find('a').each(function () {
			path += $(this).text() + '/';
		});
		path += text;
		//path = path.replace(/>/g,'/');
		if (path.charAt(path.length - 1) !== '/') {
			path = path + '/';
		}
		_explorer.routerule(path, prefix);
		return false;
	});
	//输入地址栏实现切换
	$(document).off('keyup.referer_path').on('keyup.referer_path', '.address-container .referer_path', function (e) {
		if (e.keyCode === 13) {
			e.preventDefault();
			var path = $(this).val().trim().replace(/\\/g, '/');
			var hash = false;
			switch (path) {
				case '我的网盘':
					_explorer.routerule(path);
					return false;
					break;
				case '动态':
					hash = 'dynamic';
					break;
				case '回收站':
					hash = 'recycle';
					break;
				case '分享':
					hash = 'share';
					break;
				case '收藏':
					hash = 'collection';
					break;
				case '最近使用':
					hash = 'recent';
					break;
				case '文件夹权限':
					hash = 'perm';
					break;
				case '功能管理':
					hash = 'app';
					break;
				case '图片':
				case '文档':
					path = '类型:' + path;
					break;
			}
			var textprefix = /[:：]/;
			var patharr = [];
			var prefix = '';
			if (textprefix.test(path)) {
				patharr = path.split(/[:：]/);
				prefix = patharr[0];
				path = patharr[1];
				if (path.charAt(path.length - 1) !== '/') {
					path = path + '/';
				}
				_explorer.routerule(path, prefix);
				return false;
			}

			if (hash) {
				location.hash = hash;
				return false;
			}
			_explorer.routerule(path);
			return false;
		}

	});
};
_explorer.routerule = function (path, prefix) {
	if (location.hash.indexOf('cloud') != -1) {
		showmessage('网络挂载不支持手动输入地址进行切换','error',3000,1);
		return false;
	}
	if (path.charAt(path.length - 1) !== '/') {
		path = path + '/';
	}
	var queryobj = {
		'name': path
	};
	//获取前缀
	if (prefix) {
		switch (prefix) {
			case '群组':
				queryobj.prefix = 'g';
				break;
			case '机构':
				queryobj.prefix = 'o';
				break;
			case '类型':
				queryobj.prefix = 'c';
				break;
		}
	}

	$.post(_explorer.appUrl + '&op=ajax&do=getfid', queryobj, function (data) {
		if (data.success) {
			var hash = '';
			if (!isNaN(parseInt(data.success['gid']))) {
				hash = 'group&do=file&gid=' + data.success['gid'] + (data.success['fid'] ? '&fid=' + data.success['fid'] : '');
			} else if (!isNaN(parseInt(data.success['cid']))) {
				hash = 'catsearch&do=searchfile&id=' + data.success['cid'];
			} else {
				hash = 'home&do=file&fid=' + data.success['fid'];
			}
			location.hash = hash;
		} else if (data.error) {
			showmessage('没有找到该路径', 'info', 3000, 1);
		} else {
			showmessage(__lang.do_failed, 'error', 3000, 1);
		}
	}, 'json').fail(function (jqXHR, textStatus, errorThrown) {
		showmessage(__lang.do_failed, 'error', 3000, 1);
	});
	return false;
};
_explorer.hashHandler = function () { //处理页面hash变化
	var hash = location.hash;
	hash = hash.replace(/^#/i, '');
	_explorer.jstree_select(hash);
	if (!hash) {
		hash = 'recent';
	}
	if (hash === _explorer.hash) {
		return false;
	}
	if (hash !== _explorer.hash) {
		_explorer.getRightContent(hash, $('.middleconMenu'));
		_explorer.hash = hash;
	} else {
		_explorer.hash = hash;
	}
	_explorer.topMenu(hash);
	return false;
};
_explorer.getRightContent = function (hash, container) { //处理右侧页面加载
	//每次切换页面时隐藏分页
	$('.bs-pagination-bar').css('display', 'none');
	var searchpreg = /#searchFile/;
	if (!searchpreg.test(hash)) {
		try {
			resetting_condition();
		} catch (e) {}
	}
	if(window.innerWidth < 1024) {
		_explorer.infoPanelOpened = 0;
	}
	$('.document-data').removeClass('active');
	$('[data-hash="' + hash + '"]').addClass('active');
	var url = _explorer.appUrl + '&op=' + hash;
	jQuery('.middleconMenu').load(url, function (response, status, xhr) {
		if (status === "error") {
			console.error("加载失败：", xhr.status, xhr.statusText);
			$('.middleconMenu').html('<div class="emptyPage"><img src="static/image/common/no_list.png"><div class="emptyPage-text text-danger">加载内容失败，请刷新重试。</div></div>');
		} else {
			$(document).trigger('ajaxLoad.middleContent', [hash]);
		}
	});
};
_explorer.topMenu = function (hash, fid) {
	var shownewbuild = false;
	if (hash) {
		//根据hash值判断是否显示在头部
		if (hash == 'groupmanage' || hash == 'app' || hash == 'dynamic' || hash == 'mygroup' || hash.indexOf('share') == 0 || hash == 'filestats') {
			jQuery('.topmenu').css('display', 'none');
			jQuery('.rightswitch').hide();
			if(hash.indexOf('recycle') == 0 || hash.indexOf('cloud') == 0){
				jQuery('.listchange').show();
			}else{
				jQuery('.listchange').hide();
			}
			_explorer.infoPanel_hide = 1; //标识右侧面板有没有
		} else {
			jQuery('.topmenu').css('display', 'block');
			jQuery('.listchange').show();
			jQuery('.rightswitch').show();
			if (hash == 'cloud') {
				jQuery('.listchange').hide();
				jQuery('.rightswitch').hide();
				jQuery('.topmenu').css('display', 'none');
				_explorer.infoPanel_hide = 1;
			} else {
				_explorer.infoPanel_hide = 0;
			}
		}
		_explorer.toggleRight();
		if (hash.indexOf('home') == 0 || (hash.indexOf('group') == 0 && hash.indexOf('groupmanage') == -1) || hash.indexOf('filestats') == 0) { //判断hash隐藏或显示新建上传
			jQuery('.new-buildMenu').show();
            shownewbuild = true;
		} else {
			jQuery('.new-buildMenu').hide();
            shownewbuild = false;
		}
	}
	if (fid && shownewbuild) {
		//判断新建和上传图标显示
		var folderperm = false;
		var uploadperm = false;
		if (!_explorer.Permission_Container('upload', fid)) { //文件夹权限(判断是否有文件夹权限如果没有隐藏文件夹相关新建上传)
			jQuery('.new-buildMenu').find('li').not('.folderPermMust').hide();
		} else {
			jQuery('.new-buildMenu').find('li').not('.folderPermMust').show();
			folderperm = true;
		}
		if (!_explorer.Permission_Container('folder', fid)) { //其它类型新建权限，若果无权限，隐藏文件相关权限
			jQuery('.new-buildMenu').find('li.folderPermMust').hide();
		} else {
			jQuery('.new-buildMenu').find('li.folderPermMust').show();
			uploadperm = true;
		}
		if (folderperm || uploadperm) { //如果没有文件夹权限和文件权限，隐藏新建上传菜单
			jQuery('.new-buildMenu').show();
		}else{
			jQuery('.new-buildMenu').hide();
		}
	} else {
		jQuery('.new-buildMenu').hide();
	}
};
//通过hash值来设置左侧树的选择指示
_explorer.jstree_select = function (hash) {
	if (!hash) {
		hash = location.hash.replace('#', '');
	}
	var op = hash.replace(/&(.+?)$/ig, ''); //(hash,'op');
	var fid = _explorer.getUrlParam(hash, 'fid');
	if (op === 'group') {
		var gid = _explorer.getUrlParam(hash, 'gid');
		_explorer.open_node_by_id(fid, gid);
	} else if (op === 'home') {
		_explorer.open_node_by_id(fid);
	} else if (op === 'cloud') {
		var inst = $('#position').jstree(true);
		if (!inst || typeof inst.select_node !== 'function') {
			console.warn('jstree instance is not available');
			return;
		}
		var bz = _explorer.getUrlParam(hash, 'bz');
		if (bz) {
			bz = bz.replace(/:/g, '_');
			var node = inst.get_node('#bz_' + bz);
			if (node) {
				inst.select_node('#bz_' + bz);
			} else {
				node = inst.get_node('#mycloud');
				inst.open_node(node, function (node) {
					inst.select_node('#bz_' + bz);
				});
			}
		} else {
			inst.select_node('#mycloud');
		}
	} else if (op === 'mygroup') {
		$('#position').jstree(true).select_node('#group');
	} else {
		if ($('#position').length > 0) {
			$('#position').jstree(true).deselect_all();
		}
	}
};
_explorer.open_node_by_id = function (fid, gid,bz) {
	var inst = $('#position').jstree(true);
	var node = null;
	if (fid) {
		node = inst.get_node('#f_' + fid) || inst.get_node('#u_' + fid);
	} else if (gid) {
		node = inst.get_node('#g_' + gid) || inst.get_node('#gid_' + gid);
	} else if (bz) {
		node = inst.get_node('#bz_' + bz);
	} else {
		inst.deselect_all();
		return;
	}
	if (node) {
		inst.deselect_all();
		var selects = inst.get_selected();
		for (var i = 0; i < selects.length; i++) {
			if (selects[i] === node.id) {
				continue;
			}
			inst.deselect_node('#' + selects[i]);
		}
		inst.select_node(node);
	} else {
		$.post(_explorer.appUrl + '&op=grouptree&do=getParentsArr', {
			'fid': fid,
			'gid': gid,
			'bz': bz
		}, function (data) {
			var node = inst.get_node('#' + data[0]);
			_explorer.open_node_bg(inst, node, data);
		}, 'json').fail(function (jqXHR, textStatus, errorThrown) {
            showmessage(__lang.do_failed, 'error', 3000, 1);
        });
	}
};
_explorer.open_node_bg = function (inst, node, arr) {
	inst.open_node(node, function (node) {
		var i = jQuery.inArray(node.id, arr);
		if (i < arr.length && i > -1 && document.getElementById(arr[i + 1])) {
			_explorer.open_node_bg(inst, document.getElementById(arr[i + 1]), arr);
		} else {
			var gid = arr[i + 1];
			if(node.id == 'group' && gid && !inst.get_node(gid)){
				var parentnode = inst.get_node('#group');
				$.post('index.php?mod=explorer&op=grouptree&do=create_group', {'id': gid}, function (data) {
					if (data) {
						if(data['group']){
							var newnode = {
								'text': data['group']['text'],
								'icon': data['group']['icon'],
								'id': data['group']['id'],
								'type':'folder',
								'li_attr':data['group']['li_attr'],
								'children':data['group']['children']
							};
							inst.create_node(parentnode, newnode, 'last', function () {
								inst.open_node(parentnode);
								inst.set_type(newnode,'group');
								inst.deselect_all();
								inst.select_node(newnode);
							});
						}

					}
				},'json').fail(function (jqXHR, textStatus, errorThrown) {
					showmessage(__lang.do_failed, 'error', 3000, 1);
				});
				return false;
			} else{
				inst.deselect_all();
				inst.select_node(node);
			}
		}
	});
};
_explorer.getUrlParam = function (url, name) {
	if (!name) {
		return url;
	}
	var reg = new RegExp("(^|&)" + name + "=([^&]*)(&|$)");
	if (!url) {
		return '';
	}
	var r = url.match(reg);

	if (r !== null) {
		return decodeURIComponent(r[2]);
	}
};
//设定层高度
_explorer.setHeight = function (els) {
	var clientHeight = document.documentElement.clientHeight;
	els.each(function () {
		var el = $(this);
		var pos = el.offset();
		var height = clientHeight - pos.top;
		el.css('height', height);
	});
};
//带有.scroll-y的层设置滚动条
_explorer.Scroll = function (els) {
	var clientHeight = document.documentElement.clientHeight;
	var rightMenu = $('.rightMenu');
	if (!els) {
		els = $('.scroll-y');
	}
	_explorer.setHeight($('.height-100'));
	els.each(function () {
		var elDom = this;
		var el = $(elDom);
		var pos = el.offset();
		var height = clientHeight - pos.top;
		if (el.data('subtractor')) {
			height = height - el.data('subtractor');
		}
		el.css({
			'overflow': 'auto',
			'height': height,
			'position': 'relative'
		});
		if (elDom.ps) {
			elDom.ps.update();
		} else {
			elDom.ps = new PerfectScrollbar(elDom);
		}
	});
	var $bar = $('.bs-pagination-bar');
    if ($bar.length) {
        var rightOffset = 0;
        if (rightMenu.is(':visible')) {
            rightOffset = rightMenu.outerWidth(true) || 0;
        }

        $bar.css({
			right: rightOffset + 'px'
        });
    }
	var table_100 = $('.table_100');
	if ($(window).width() <= 1024) {
		rightMenu.css({
			top: 0
		});
		table_100.css({
			width: '100%'
		});
	} else {
		var topOffset = $('.topmenu')[0].getBoundingClientRect().bottom;
		rightMenu.css({
			top: topOffset + 'px',
		});
		table_100.css({
			width: table_100.attr('data-width')
		});
	}
};

function checkAll(type, form, value, checkall, changestyle) {
	checkall = checkall ? checkall : 'chkall';
	for (var i = 0; i < form.elements.length; i++) {
		var e = form.elements[i];
		if (type === 'option' && e.type === 'radio' && e.value === value && e.disabled !== true) {
			e.checked = true;
		} else if (type === 'value' && e.type === 'checkbox' && e.getAttribute('chkvalue') === value) {
			e.checked = form.elements[checkall].checked;

		} else if (type === 'prefix' && e.name && e.name !== checkall && (!value || (value && e.name.match(value)))) {
			e.checked = form.elements[checkall].checked;
			if (changestyle) {
				if (e.parentNode && e.parentNode.tagName.toLowerCase() === 'li') {
					e.parentNode.className = e.checked ? 'checked' : '';
				}
				if (e.parentNode.parentNode && e.parentNode.parentNode.tagName.toLowerCase() === 'div') {
					e.parentNode.parentNode.className = e.checked ? 'item checked' : 'item';
				}
			}
		}
	}
}
function dfire(e) {
	jQuery(document).trigger(e);
}
//增加统计数
function addstatis(rid) {
	if (_explorer.hash.indexOf('cloud') != -1) return;
	var remsg = false;
	$.ajax({
		type: 'post',
		url: MOD_URL + '&op=filestatis&do=addopenrecord',
		data: {
			'rid': rid
		},
		async: false,
		dataType: 'json',
		success: function (data) {
			if (data.msg === 'success') {
				remsg = true;
			}
		},
		error: function(xhr, status, error) {
			showmessage('Request failed:' + status +' ' +error, 'error', 3000, 1);
		}
	});
	return remsg;
}
function riddesc(rid,desc) {
	if (!rid) return;
	var data = {
		'desc':desc,
		'rid':rid
	};
	jQuery.post(_explorer.appUrl + '&op=dzzcp&do=riddesc', data, function (json) {
		if(json.success){
			_filemanage.prototype._selectInfo();
		} else if(json.msg){
			showmessage(json.msg, 'danger', 3000, 1);
		} else {
			showmessage(__lang.do_failed, 'danger', 3000, 1);
		}
	}, 'json').fail(function (jqXHR, textStatus, errorThrown) {
		showmessage(__lang.do_failed, 'error', 3000, 1);
	});
}
function infoversion(obj) {
	var rid = $(obj).data('rid');
	var vid = $(obj).data('vid');
	var querystr = '';
	if (rid) {
		querystr += '&rid=' + rid;
	}
	if (vid) {
		querystr += '&vid=' + vid;
	}
	showWindow('property', MOD_URL + '&op=ajax&do=infoversion' + querystr, 'get', 0);
	return false;
};
function deletethisversion(obj) {
	var rid = $(obj).data('rid');
	var vid = $(obj).data('vid');
	if (!vid) {
		return false;
	}
	layer.confirm('删除后将无法找回，确认要进行该操作吗?', {skin:'lyear-skin-danger',title:'删除该版本'}, function(index){
		layer.msg(__lang.deleting_not_please_close, {offset:'10px',time:0});
		$.post(MOD_URL+'&op=ajax&do=deletethisversion', {'rid':rid,'vid': vid}, function (json) {
			if(json.msg=='success'){
				layer.msg(__lang.delete_success, {offset:'10px'});
				$('.version_' + vid).remove();
			}else{
				layer.alert(json.error, {skin:'lyear-skin-danger'});
			}
		},'json').fail(function (jqXHR, textStatus, errorThrown) {
			layer.msg(__lang.do_failed, {offset:'10px'});
		});
	});
	return false;
};
function editVersionName(obj) {
	var rid = $(obj).data('rid');
	var vid = $(obj).data('vid');
	var querystr = '';
	if (rid) {
		querystr += '&rid=' + rid;
	}
	if (vid) {
		querystr += '&vid=' + vid;
	}
	showWindow('property', MOD_URL + '&op=ajax&do=editFileVersionInfo' + querystr, 'get', 0);
	return false;
};
function viewversion(obj) {
	var path = $(obj).data('dpath');
	var viewhref = 'share.php?a=view&s=' + path;
	var vid = $(obj).data('vid');
	if (vid) {
		viewhref += '&vid=' + vid;
	}
	window.open(viewhref);
}
function primaryVersion(obj) {
	var el = $(obj);
	var vid = el.data('vid');
	var primaryVersion = el.data('primary');
	//如果当前版本已经是主版本或者只有当前版本
	if (typeof vid == 'undefined' || !vid || primaryVersion == 'yes') {
		showmessage('当前版本已经是主版本了','info',3000,1);
		return false;
	}
	$.post(MOD_URL+'&op=dzzcp&do=setpramiryversion', {'vid': vid}, function (data) {
		if (data['success']) {
			var datas = data['data'];
			$('.version_menu').each(function () {
				$(this).find('.badge-outline-primary').remove().end().find('.dropdown-menu-version .primary_versions').data('primary', 'no');
			})
			$('.version_' + vid).find('div.versioninfos').append('<span class="badge badge-outline-primary">'+__lang.principal_edition+'</span>').end().find('.dropdown-menu-version .pramiry_version').data('primary', 'yes');
			;
			_explorer.sourcedata.icos[datas.rid] = datas;
			datas.vid = 0;
			_filemanage.cons['f-' + datas.pfid].CreateIcos(datas, true);
			_filemanage.prototype._selectInfo();
		} else {
			layer.alert(data['msg'], {skin:'lyear-skin-danger'});
		}
	}, 'json').fail(function (jqXHR, textStatus, errorThrown) {
		showmessage(__lang.do_failed, 'error', 3000, 1);
	});
};
function commentdelete(id) {
    var commentid = id;
    if(typeof commentid == 'undefined' || commentid < 0){
        layer.alert('{lang delete_error}', {skin:'lyear-skin-danger'});
    }
    layer.confirm(__lang.delete_filenorecover_confirm, {title:__lang.delete_comment_confirm,skin:'lyear-skin-danger'}, function(index){
		layer.msg(__lang.recovering_not_please_close, {offset:'10px',time:0});
		$.post(MOD_URL+'&op=dynamic&do=deletecomment',{'id':commentid},function(data){
        if(data['success']){
			$('.comment_' + id).remove();
            layer.msg('删除成功', {offset:'10px'});
        }else if(data['error']){
            layer.alert(data['error'], {skin:'lyear-skin-danger'});
        }
    },'json').fail(function (jqXHR, textStatus, errorThrown) {
            showmessage('{lang do_failed}', 'error', 3000, 1);
        });
	});
}
function comment_file(form) {
    var form = $(form);
    var commentArea = form.closest('.comment-area');
    var textarea = commentArea.find('.leave_message');
    
    if (textarea.val().length < 1) {
        textarea.focus();
        return false;
    }
    
    $.post(form.attr('action'), form.serialize(), function (data) {
        if (data['success']) {
			if ($('.comment-tab').hasClass('active')) {
				jQuery('.comment-tab').click();
			}
			if ($('.property-comment-tab').hasClass('active')) {
				var rid = $('.property-comment-tab').data('rid');
				var fid = $('.property-comment-tab').data('fid');
				ajaxget(MOD_URL+'&op=ajax&do=comment&property=1&rid='+rid+'&fid='+fid, 'fwin_content_property');
			}
            showmessage('评论成功','success',3000,1);
        } else if(data['error']) {
            showmessage(data['error'],'error',3000,1);
        } else {
            showmessage('评论失败','error',3000,1);
        }
        textarea.val('').trigger('input');
    }, 'json').fail(function (jqXHR, textStatus, errorThrown) {
        showmessage(__lang.do_failed, 'error', 3000, 1);
    });
    
    return false;
}
function rightinfo(obj) {
	if (!_explorer.infoPanelOpened || _explorer.infoPanel_hide) {
		return;
	}
	var el = $(obj);
	var rid = el.data('rid');
	var fid = el.data('fid');
	var item = el.data('item');
	jQuery('.tab-content').scrollTop(0);
	jQuery('.right-tab-'+item).html('<div class="emptyPage"><i class="layui-icon layui-icon-loading layui-anim layui-anim-rotate layui-anim-loop" style="font-size:30px;"></i></div>');
	switch(item){
		case 'perm':
			ajaxget(MOD_URL+'&op=ajax&do=perm&rid='+rid+'&fid='+fid,'perm-tab','perm-tab')
		break;
		case 'comment':
		    ajaxget(MOD_URL+'&op=ajax&do=comment&rid='+rid+'&fid='+fid,'comment-tab','comment-tab')
		break;
		case 'dynamic':
			ajaxget(MOD_URL+'&op=ajax&do=dynamic&rid='+rid+'&fid='+fid,'dynamic-tab','dynamic-tab')
		break;
		case 'version':
			ajaxget(MOD_URL+'&op=ajax&do=version&rid='+rid,'version-tab','version-tab')
		break;
	}
}
function editgroupperm(rid,fid){
	showWindow('property', MOD_URL+'&op=ajax&do=selectperm&fid='+fid+'&rid='+rid+'&new=0','get','0');
}
function historyupload(obj,rid) {
	var el = $(obj);
	el.off();
	el.fileupload({
        url: MOD_URL + '&op=ajax&do=uploadfiles',
        dataType: 'json',
        autoUpload: true,
        maxChunkSize: parseInt(_explorer.space.maxChunkSize), //2M
        dropZone: '.historyMenu',
        pasteZone: '.historyMenu',
        maxFileSize: parseInt(_explorer.space.maxattachsize) > 0 ? parseInt(_explorer.space.maxattachsize) : null, // 5 MB
        acceptFileTypes: new RegExp(attachextensions, 'i'),
        sequentialUploads: true
    }).on('fileuploadadd', function (e, data) {
        layerupload();
        data.context = $('<li class="dialog-file-list"></li>').appendTo($('.dialog-filelist-ul'));
        $.each(data.files, function (index, file) {
            $(getItemTpl(file)).appendTo(data.context);
           _upload.total++;
            $('#upload_header_status').html(__lang.upload_processing);
            $('#upload_header_number_container').show();
            $('#upload_header_total').html(_upload.total);
        });
    }).on('fileuploadsubmit', function (e, data) {
        data.context.find('.upload-cancel').off('click').on('click', function () {
            data.abort();
            data.files = '';
            uploaddone();
            $(this).parents('.dialog-info').find('.upload-cancel').hide();
            $(this).parents('.dialog-info').find('.upload-file-status').html('<span class="cancel show_uploading_status"><em></em><i>' + __lang.already_cancel + '</i></span>');
        });
        $.each(data.files, function (index, file) {
            file.relativePath = (file.relativePath) ? file.relativePath + file.name : '';
            var relativePath = (file.webkitRelativePath ? file.webkitRelativePath : file.relativePath);
            data.formData = {relativePath: relativePath};
            return;
        });
    }).on('fileuploadprocessalways', function (e, data) {
        var index = data.index,
            file = data.files[index];
        if (file.error) {
            uploaddone('error');
            var err = file.error ? file.error  : __lang.upload_failure;
            data.context.find('.upload-file-status').html('<span class="text-danger" title="' + err + '">' + err + '</span>');
        }
    }).on('fileuploadprogress', function (e, data) {
        var index = data.index;
        _upload.bitrate = formatSize(data.bitrate / 8);
        var progre = parseInt(data.loaded / data.total * 100, 10);
        data.context.find('.upload-file-status .speed').html(_upload.bitrate + '/s');
        data.context.find('.upload-file-status .precent').html(progre + '%');
    }).on('fileuploadprogressall', function (e, data) {
        _upload.bitrate = formatSize(data.bitrate / 8);
        var progre = parseInt(data.loaded / data.total * 100, 10);
        uploadprogress(_upload.bitrate + '/s', progre + '%');
        _upload.el.find('.panel-heading .upload-progress-mask').css('width', progre + '%');
    }).on('fileuploaddone', function (e, data) {
        uploaddone();
        data.context.find('.upload-progress-mask').css('width', '0%');
        data.context.find('.upload-cancel').hide();
        $.each(data.result.files, function (index, file) {
            if (file.error) {
                var err = file.error ? file.error  : __lang.upload_failure;
                data.context.find('.dialog-info .upload-file-status').html('<span class="text-danger" title="' + err + '">' + err + '</span>');
            } else {
                var filedata = file.data;
                //_upload.tips.find('.dialog-body-text').html(_upload.completed + '/' + _upload.total);
                data.context.find('.upload-file-status .precent').html(__lang.update_finish);
                data.context.addClass('success').find('.upload-file-status .speed').html('');
                data.context.find('.upload-file-operate').html('');
				data.context.find('.process').css('display', 'none');
                $.post(MOD_URL+'&op=dzzcp&do=uploadnewVersion', {
                    'rid': rid,
                    'aid': filedata.aid,
                    'name': filedata.filename
                }, function (data) {
                    if (data['success']) {
                        var resourcesdata = data['filedata'];
                        $('.detailsimage').attr('src', SITEURL + resourcesdata['img']);
                        $('.right-imgname').html(resourcesdata['name']).attr('title', resourcesdata['name']);
                        _explorer.sourcedata.icos[resourcesdata.rid] = resourcesdata;
						if (_filemanage.cons['f-' + resourcesdata.pfid]) {
                        	_filemanage.cons['f-' + resourcesdata.pfid].CreateIcos(resourcesdata, true);
						}
                        resourcesdata.vid = 0;
						if ($('.version-tab').hasClass('active')) {
							jQuery('.version-tab').click();
						}
						if ($('.index-tab').hasClass('active')) {
							_filemanage.prototype._selectInfo();
						}
						if ($('.property-version-tab').hasClass('active')) {
							var rid = $('.property-version-tab').data('rid');
							ajaxget(MOD_URL+'&op=ajax&do=version&property=1&rid='+rid, 'fwin_content_property');
						}
                    } else if (data['error']) {
                        layer.alert(data['error'], {skin:'lyear-skin-danger'});
                    }
                }, 'json').fail(function (jqXHR, textStatus, errorThrown) {
                    showmessage('{lang do_failed}', 'error', 3000, 1);
                });
            }
        });

    }).on('fileuploadfail', function (e, data) {
        $.each(data.files, function (index, file) {
            uploaddone();
            data.context.find('.upload-item.percent').html('<span class="text-danger" title="' + file.error + '">' + file.error + '</span>');
        });

    });
}
function getItemTpl(file) {
	var relativePath = (file.webkitRelativePath ? file.webkitRelativePath : (file.relativePath ? file.relativePath : file.name));
	var filearr = file.name.split('.');
	var ext = filearr.pop();
	var imgicon = '<img src="dzz/images/extimg/' + ext + '.png" onerror="replace_img(this)" style="width:24px;height:24px;position:absolute;left:0;"/>';
	var html =
		'<div class="process" style="position:absolute;z-index:-1;height:100%;background-color:#e8f5e9;-webkit-transition:width 0.6s ease;-o-transition:width 0.6s ease;transition:width 0.6s ease;width:0%;"></div> <div class="dialog-info"> <div class="upload-file-name">' +
		'<div class="dialog-file-icon" align="center">' + imgicon + '</div> <span class="name-text">' + file.name + '</span> ' +
		'</div> <div class="upload-file-size">' + (file.size ? formatSize(file.size) : '') + '</div> <div class="upload-file-path">' +
		'<a title="" class="" href="javascript:;">' + relativePath + '</a> </div> <div class="upload-file-status"> <span class="uploading"><em class="precent"></em><em class="speed">排队中</em>' +
		'</span> <span class="success"><em></em><i></i></span> </div> <div class="upload-file-operate"> ' +
		'<em class="operate-pause"></em> <em class="operate-continue"></em> <em class="operate-retry"></em> <em class="operate-remove"></em> ' +
		'<a class="error-link upload-cancel" href="javascript:void(0);">取消</a> </div> </div>';
	return html;
}
function uploaddone(flag) {
	_upload.completed++;
	_upload.completed++;
	if(flag == 'error') _upload.errored++;
	else _upload.succeed++;
	if (_upload.completed >= _upload.total) {
		$('#upload_header_status').html(__lang.upload_finish);
		$('#upload_header_completed').html(_upload.succeed);
		$('#upload_header_total').html(_upload.total);
		$('#upload_header_progress').css('width', 0);
		if (_upload.speedTimer) window.clearTimeout(_upload.speedTimer);
		_upload.speedTimer = window.setTimeout(function () {
			$('#upload_header_speed').hide();
			//_upload.el.find('li.success').remove();
		}, 3000);
	} else {
		$('#upload_header_completed').html(_upload.succeed);
	}
	var li=$('.dialog-filelist-ul').find('li.success');
	if(_upload.maxli && li.length>=_upload.maxli){
		//li.remove();
	}
}
function uploadprogress(speed, per) {
	_upload.el.find('.upload-speed').show().find('.upload-speed-value').html(speed);
	if (_upload.speedTimer) window.clearTimeout(_upload.speedTimer);
	_upload.speedTimer = window.setTimeout(function () {
		_upload.el.find('.upload-speed').hide();
	}, 2000);
}
function checkStatusBtn(id) {
	var checkStatus = layui.table.checkStatus(id);
	var isChecked = checkStatus.data.length > 0;
	var buttonIds = ['getCheckDataBtn', 'deletebtn'];
	buttonIds.forEach(function(btnId) {
		var btn = document.getElementById(btnId);
		if (btn) {
			if (isChecked) {
				btn.removeAttribute('disabled');
				btn.classList.remove('layui-btn-disabled');
			} else {
				btn.setAttribute('disabled', 'disabled');
				btn.classList.add('layui-btn-disabled');
			}
		}
	});
}

_explorer.isPower=function(power,action){//判断有无权限;
	var actionArr={ 'flag' 		: 1,		//标志位为1表示权限设置,否则表示未设置，继承上级；
					'read1'		: 2,		//读取自己的文件
					'read2'		: 4,		//读取所有文件
					'delete1'		: 8,		//删除自己的文件
					'delete2'		: 16,		//删除所有文件
					'edit1'		: 32,		//编辑自己的文件
					'edit2'		: 64,		//编辑所有文件
					'download1'   : 128,		//下载自己的文件
					'download2'	: 256,		//下载所有文件
					'copy1'       : 512,		//拷贝自己的文件
					'copy2'       : 1024,		//拷贝所有文件
					'upload'		: 2048,		//上传
					// 'newtype'		: 4096,		//新建其他类型文件（除文件夹、网址、dzz文档、视频、快捷方式以外）
					'folder'      : 8192,		//新建文件夹
					// 'link'    	: 16384,	//新建网址
					// 'dzzdoc'   	: 32768,	//新建dzz文档  
					// 'video'		: 65536,	//新建视频
					// 'shortcut'	: 131072,	//快捷方式
					'share'   	: 262144,	//分享
					'approve' : 524288, //审批
					'comment' : 1048576, //评论
	};
	var perm = actionArr[action];
	if(perm < 1) return false;
	// 位运算：权限值与操作位的交集不为0，则有权限
	return (parseInt(power) & perm) !== 0;
}
_explorer.FolderSPower=function(power,action){//判断有无权限;
	var actionArr={   'delete'  : 1,		
  					  'folder'  : 2,		
					  'link'   	: 4,		
					  'upload'  : 8,      
					  'document': 16,
					  'dzzdoc'	: 32,
					  'app'	  	: 64,
					  'widget'	: 128,	
					  'user'    : 256,
					  'shortcut': 512,
					  'discuss' :1024,
					  'download' :2048	 	 
	};
	if(action=='copy') action='delete';
	if(parseInt(actionArr[action])<1) return true;
	//权限比较时，进行与操作，得到0的话，表示没有权限  
    if( (power & parseInt(actionArr[action])) == parseInt(actionArr[action]) ) return false;  
    return true; 
}
_explorer.Permission_Container=function(action,fid){
	//预处理些权限
	if(!_explorer.sourcedata.folder[fid]) return false;
	var perm=_explorer.sourcedata.folder[fid].perm;
	var sperm=_explorer.sourcedata.folder[fid].fsperm;	
	var gid=_explorer.sourcedata.folder[fid].gid;
	//首先判断超级权限
	if(!_explorer.FolderSPower(sperm,action)) return false;
	if(_explorer.space.uid<1) return false;//游客没有权限；
	/*if(_explorer.space.self>1){
		 return true;//系统管理员有权限
	}*/
	if(gid>0){
		if(action=='admin'){
			if(_explorer.space.self>1 || _explorer.sourcedata.folder[fid].ismoderator>0) return true;
			else return false;
		}else if(action=='rename'){
			action='edit';
		}else if(action=='multiselect'){
			action='copy';
		}else if(jQuery.inArray(action,['link','dzzdoc','newtype'])>-1 ){
			action='upload';
		}
	}else{
		if(action=='admin' || action=='multiselect'){
			//是自己的目录有管理权限
			if(_explorer.space.uid==_explorer.sourcedata.folder[fid].uid) return true;
			//云端的资源默认都有管理权限；
			if(_explorer.sourcedata.folder[fid].bz) return true;
		}
		if(action=='rename'){
			action='edit';
		}else if(jQuery.inArray(action,['link','dzzdoc','newtype'])>-1 ){
			action='upload';
		}
	}
	if(jQuery.inArray(action,['read','delete','edit','download','copy'])>-1){
		if(_explorer.myuid==_explorer.sourcedata.folder[fid].uid) action+='1';
		else action+='2';
	}
	return _explorer.isPower(perm,action);
}
_explorer.Permission=function(action,data){
	if(!data) return false;
	if(_explorer.myuid<1) return false; //游客无权限；
	if(data.isdelete>0) return true; //回收站有权限；
	var fid=data.pfid;
	if(action=='download'){ //不是附件类型的不能下载
		if(data.type!='document' && data.type!='attach' && data.type!='image' && data.type!='folder') return false;
	}else if(action=='copy'){ //回收站内不能复制
		if(data.flag=='recycle') return false;
	}else if(action=='paste'){ //没有复制或剪切，没法粘帖
		if(_explorer.cut.icos.length<1) return false;
		action=_explorer.sourcedata.icos[_explorer.cut.icos[0]].type;
	}else if(action=='chmod'){ //修改权限
		if(data.bz && data.bz.split(':')[0]=='ftp') return true;
		else return false;
	}else if(action=='rename'){ //重命名
		if(data.type=='folder' && data.bz && (data.bz.split(':')[0]=='ALIOSS' || data.bz.split(':')[0]=='qiniu')) return false;
		action='edit';
	}else if(action=='multiselect'){
		action='copy';
	}else if(action=='drag'){
		if(data.gid>0) action='copy';
		else action='admin';
	}else if(jQuery.inArray(action,['link','dzzdoc','newtype'])>-1 ){
		action='upload';
	}
	if(jQuery.inArray(action,['read','delete','edit','download','copy'])>-1){
		if(_explorer.myuid==data.uid) action+='1';
		else action+='2';
	}
	//判断文件自身权限；
	if (data.sperm && data.sperm>0) {
		return _explorer.isPower(data.sperm,action);
	}
	//判断容器权限；
	if(_explorer.sourcedata.folder[fid]) {
		return _explorer.Permission_Container(action,fid);
	} else {
		if(data.gid>0){
			if(action=='admin'){
				if(_explorer.space.self>1) return true;
				else return false;
			}
		}else{
			if(action=='admin' || action=='multiselect'){
				//是自己的目录有管理权限
				if(_explorer.space.uid==data.uid) return true;
				//云端的资源默认都有管理权限；
				if(data.bz) return true;
			}
		}
		return _explorer.isPower(data.perm,action);
	}
};

var _hotkey={
	ctrl: 0,
    alt: 0,
    shift: 0
};
jQuery(document).on('keydown',function(event){
	event=event?event:window.event;
	var tag = event.srcElement ? event.srcElement :event.target;
	if(/input|textarea/i.test(tag.tagName)){
		return true;
	}
	var e;
	if (event.which !="") { e = event.which; }
	else if (event.charCode != "") { e = event.charCode; }
	else if (event.keyCode != "") { e = event.keyCode; }
	switch(e){
		case 17:
			_hotkey.ctrl=1;
			break;
		case 18:
			_hotkey.alt=1;
			break;
		case 16:
			_hotkey.shift=1;
			break;
	}
 });
jQuery(document).on('keyup',function(event){
	event=event?event:window.event;
	var tag = event.srcElement ? event.srcElement :event.target;
	if(/input|textarea/i.test(tag.tagName)){
		return true;
	}
	var e;
	if (event.which !="") { e = event.which; }
	else if (event.charCode != "") { e = event.charCode; }
	else if (event.keyCode != "") { e = event.keyCode; }
	switch(e){
		// Enter
        case 13:
			try {
				// Alt + Enter 属性
				if (_hotkey.alt && _filemanage.selectall.icos.length>1) {
                    _filemanage.property(_filemanage.selectall.icos[0]);
                } else if(_filemanage.selectall.icos.length==1){
					_filemanage.Open(_filemanage.selectall.icos[0]);
				}
			} catch (err) {}
			break;
		case 17:
			_hotkey.ctrl=0;
			break;
		case 18:
			_hotkey.alt=0;
			break;
		case 16:
			_hotkey.shift=0;
			break;
		// ESC 键
        case 27:
            try {
            } catch (err) {}
            break;
		case 46:
		case 110: // Delete / 小键盘 Del 删除
			try{
				if(_filemanage.selectall.icos.length>0){
					_filemanage.delIco(_filemanage.selectall.icos[0]);
				}
			}catch(e){}
			break;
		// Ctrl + C 复制
        case 67:
            try {
                if (_hotkey.ctrl && _filemanage.selectall.icos.length>0) {
                    _filemanage.copy();
                }
            } catch (err) {}
            break;
		//Ctrl + Alt + E退出登录
		case 69:
			try{
				if(_hotkey.alt && _hotkey.ctrl) _header.loging_close();
			}catch(e){}
			break;
		// Ctrl + V 粘贴
        case 86:
            try {
                if (_hotkey.ctrl) {
                    _filemanage.paste(_filemanage.fid);
                }
            } catch (err) {}
            break;
		// Ctrl + X 剪切
        case 88:
            try {
                if (_hotkey.ctrl && _filemanage.selectall.icos.length>0) {
                    _filemanage.cut();
                }
            } catch (err) {}
            break;
        // F2 重命名
        case 113:
            try {
                if (_filemanage.selectall.icos.length==1) {
                    _filemanage.rename(_filemanage.selectall.icos[0]);
                }
            } catch (err) {}
            break;
	}
 });