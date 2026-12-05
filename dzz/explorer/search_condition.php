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

if (isset($_GET['requestfile']) && $_GET['requestfile']) {
    $positions = [];
    $explorer_setting = get_resources_some_setting();
    $orgs = $groups = $groupinfo = [];
    if ($explorer_setting['orgonperm']) {
        $orgs = C::t('organization')->fetch_all_orggroup($uid);//机构群组
    }

    if ($explorer_setting['grouponperm']) {
        $groupinfo = C::t('organization')->fetch_group_by_uid($uid, true);//个人群组
    }

    if ($explorer_setting['useronperm']) {
        $homefid = C::t('folder')->fetch_fid_by_flag('home');
        $positions[] = ['pname' => '我的网盘', 'pfid' => $homefid];
    }
    if ($orgs['org']) {
        $groups = array_merge($orgs['org'], $groupinfo);
    }
    
    foreach ($groups as $v) {
        if ($v['type'] == 1) {
            $positions[] = ['pname' => $v['orgname'], 'pfid' => $v['fid'], 'type' => '群组'];
        } else {
            $positions[] = ['pname' => $v['orgname'], 'pfid' => $v['fid'], 'type' => '机构'];
        }

    }
    exit(json_encode($positions));
} elseif ($_GET['do'] == 'getrecentsearch') {
    //最近搜索：读当前用户 user_setting.recent_search，最多 10 条
    $items = [];
    if ($uid) {
        $val = C::t('user_setting')->fetch_by_skey('recent_search', $uid);
        if ($val) {
            $arr = dunserialize($val);
            if (is_array($arr)) {
                foreach ($arr as $one) {
                    if (!is_array($one) || empty($one['s'])) continue;
                    $items[] = [
                        's' => $one['s'],
                        'q' => isset($one['q']) ? $one['q'] : '',
                        'label' => isset($one['label']) ? $one['label'] : '',
                        'at' => isset($one['at']) ? intval($one['at']) : 0,
                    ];
                    if (count($items) >= 10) break;
                }
            }
        }
    }
    exit(json_encode(['items' => $items]));
} elseif ($_GET['do'] == 'saverecentsearch') {
    //最近搜索：整表覆盖写回，去重并只保留 10 条
    if (!$uid) exit(json_encode(['error' => 'nologin', 'items' => []]));
    $arr = json_decode(isset($_GET['items']) ? $_GET['items'] : '', true);
    if (!is_array($arr)) $arr = [];
    $out = $seen = [];
    foreach ($arr as $one) {
        if (!is_array($one) || empty($one['s'])) continue;
        $s = trim((string)$one['s']);
        if ($s === '' || isset($seen[$s])) continue;
        $seen[$s] = 1;
        $out[] = [
            's' => mb_substr($s, 0, 500),
            'q' => isset($one['q']) ? mb_substr((string)$one['q'], 0, 100) : '',
            'label' => isset($one['label']) ? mb_substr((string)$one['label'], 0, 100) : '',
            'at' => time(),
        ];
        if (count($out) >= 10) break;
    }
    C::t('user_setting')->update_by_skey('recent_search', serialize($out), $uid);
    exit(json_encode(['items' => $out]));
} elseif ($_GET['do'] == 'getuser') {
    $term = trim($_GET['q']);
    $page = empty($_GET['page']) ? 1 : intval($_GET['page']);
    $perpage = 30;
    $start = ($page - 1) * $perpage;
    $uids = [];
    $param_user = ['user', 'user_status'];
    $sql_user = "where u.status<1 ";

    if ($term) {
        $sql_user .= " and u.username LIKE %s";
        $param_user[] = '%' . $term . '%';
    }
    $data = [];

    if ($count = DB::result_first("select COUNT(DISTINCT u.uid) from %t u  LEFT JOIN %t s on u.uid=s.uid   $sql_user", $param_user)) {
        foreach (DB::fetch_all("select DISTINCT u.uid,u.username  from %t u LEFT JOIN %t s on u.uid=s.uid  $sql_user order by s.lastactivity DESC limit $start,$perpage", $param_user) as $value) {
            $data[] = ['id' => $value['uid'],
                'text' => $value['username']
            ];
        }
    }
    exit(json_encode(['total_count' => $count + ($extra ? 1 : 0), 'items' => $data]));

}

