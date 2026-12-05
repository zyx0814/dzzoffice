<?php
/* @copyright   Leyun internet Technology(Shanghai)Co.,Ltd
 * @license     http://www.dzzoffice.com/licenses/license.txt
 * @package     DzzOffice
 * @link        http://www.dzzoffice.com
 * @author      zyx(zyx@dzz.cc)
 */
if (!defined('IN_DZZ')) {
    exit('Access Denied');
}
$uid = $_G['uid'];
$do = isset($_GET['do']) ? trim($_GET['do']) : '';
if ($do == 'delshare') {
    $shareid = explode(',', trim(isset($_GET['shareid']) ? $_GET['shareid'] : ''));
    $return = [];
    foreach ($shareid as $v) {
        $result = C::t('shares')->delete_by_id($v);
        if ($result['success']) {
            $return['msg'][$v] = $result;
        } elseif ($result['error']) {
            $return['msg'][$v] = $result['error'];
        }
    }
    exit(json_encode($return));
} elseif ($do == 'filelist') {
    $order = isset($_GET['order']) ? $_GET['order'] : 'DESC';
    $field = isset($_GET['sort']) ? $_GET['sort'] : 'dateline';
    $limit = empty($_GET['limit']) ? 50 : intval($_GET['limit']);
    $page = (isset($_GET['page'])) ? intval($_GET['page']) : 1;
    $start = ($page - 1) * $limit;
    $validfields = ['title','downs','count','dateline','endtime'];
    $validSortOrders = ['asc', 'desc'];
    if (in_array($field, $validfields) && in_array($order, $validSortOrders)) {
        $order = " ORDER BY $field $order";
    } else {
        $order = ' ORDER BY dateline DESC';
    }
    $limitsql = "limit $start,$limit";
    $list = [];
    $count = C::t('shares')->fetch_all_share_file($limitsql, $order, true);
    if ($count) {
        $sharestatus = ['-5' => lang('sharefile_isdeleted_or_positionchange'), '-4' => '<span class="layui-badge">' . lang('been_blocked') . '</span>', '-3' => '<span class="layui-badge">' . lang('file_been_deleted') . '</span>', '-2' => '<span class="layui-badge layui-bg-gray">' . lang('degree_exhaust') . '</span>', '-1' => '<span class="layui-badge layui-bg-gray">' . lang('logs_invite_status_4') . '</span>', '0' => '<span class="layui-badge layui-bg-blue">' . lang('founder_upgrade_normal') . '</span>'];
        $shareinfo = C::t('shares')->fetch_all_share_file($limitsql, $order);
        foreach ($shareinfo as $v) {
            $list[] = [
                "name" => $v['name'],
                "shareid" => $v['id'],
                "title" => '<a href="' . $v['sharelink'] . '" target="_blank"><img class="w-32 pe-2" src="'.$v['img'].'" title="'.$v['title'].'">' . $v['title'] . '</a>',
                "img" => $v['img'],
                "count" => $v['count'] ?? 0,
                "downs" => $v['downs'] ?? 0,
                "dateline" => $v['fdateline'],
                "status" => $sharestatus[$v['status']],
                "sharelink" => $v['sharelink'],
                "password" => $v['password']?: '',
                "endtime" => $v['expireday'],
                "times" => $v['times'] ? $v['count'] . '/' . $v['times'] : lang('no_limit'),
            ];
        }
    }
    header('Content-Type: application/json');
    $return = [
        "code" => 0,
        "msg" => "",
        "count" => $count ?: 0,
        "data" => $list ?: [],
    ];
    $jsonReturn = json_encode($return);
    if ($jsonReturn === false) {
        $errorMessage = json_last_error_msg();
        $errorResponse = [
            "code" => 1,
            "msg" => "JSON 编码失败，请刷新重试: " . $errorMessage,
            "count" => 0,
            "data" => [],
        ];
        exit(json_encode($errorResponse));
    }
    exit($jsonReturn);
} elseif ($do == 'qrcode') {
    //按需生成分享二维码
    $shareid = isset($_GET['shareid']) ? intval($_GET['shareid']) : 0;
    if (!$shareid) {
        exit(json_encode(['error' => lang('share_not_exists')]));
    }
    if (!C::t('shares')->fetch($shareid)) {
        exit(json_encode(['error' => lang('share_not_exists')]));
    }
    $sid = dzzencode($shareid);
    if (is_file($_G['setting']['attachdir'] . './qrcode/' . $sid[0] . '/' . $sid . '.png')) {
        $url = $_G['setting']['attachurl'] . './qrcode/' . $sid[0] . '/' . $sid . '.png';
    } else {
        $target = './qrcode/' . $sid[0] . '/' . $sid . '.png';
        $targetpath = dirname($_G['setting']['attachdir'] . $target);
        dmkdir($targetpath);
        if (!@getimagesize($_G['setting']['attachdir'] . $target)) {//生成二维码
            QRcode::png(($_G['setting']['siteurl'] . 'index.php?mod=shares&sid=' . $sid), $_G['setting']['attachdir'] . $target, 'M', 4, 2);
        }
        $url = $_G['setting']['attachurl'] . $target;
    }
    exit(json_encode(['url' => $url]));
} else {
    require template('share_content');
}