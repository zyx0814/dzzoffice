<?php
/*
 * @copyright   Leyun internet Technology(Shanghai)Co.,Ltd
 * @license     http://www.dzzoffice.com/licenses/license.txt
 * @package     DzzOffice
 * @link        http://www.dzzoffice.com
 * @author      zyx(zyx@dzz.cc)
 */

if (!defined('IN_DZZ')) {
    exit('Access Denied');
}
if (!$_G['uid']) {
    exit('to_login');
}
$do = empty($_GET['do']) ? '' : trim($_GET['do']);
$data = [];
if ($do == 'folder') {
    $fid = intval($_GET['fid']);
    if ($fid < 0) exit('error');
    $iconview = intval($_GET['iconview']);
    if ($iconview < 0) exit('error');
    if ($iconview) $data['iconview'] = $iconview;
    if (isset($_GET['disp'])) $data['disp'] = intval($_GET['disp']);
    if ($data && perm_check::checkperm_Container($fid, 'admin')) {
        C::t('folder')->update($fid, $data);
    }
    $usericonview = C::t('user_setting')->fetch_by_skey('iconview');
    if (isset($usericonview)) {
        C::t('user_setting')->update_by_skey('iconview', $iconview);
    } else {
        C::t('user_setting')->insert_by_skey('iconview', $iconview);
    }
    exit('success');
} elseif ($do == 'catsearch') {
    $cid = intval($_GET['catid']);
    if (isset($_GET['iconview'])) $data['iconview'] = intval($_GET['iconview']);
    if (isset($_GET['disp'])) $data['disp'] = intval($_GET['disp']);
    if ($data) {
        $update = C::t('resources_cat')->update($cid, $data);
    }
    exit('success');
} elseif ($do == 'search') {
    if (isset($_GET['iconview'])) $data['iconview'] = intval($_GET['iconview']);
    if (isset($_GET['disp'])) $data['disp'] = intval($_GET['disp']);
    foreach ($data as $k => $v) {
        if ($settinginfo = C::t('user_setting')->fetch_by_skey($k)) {
            C::t('user_setting')->update_by_skey($k, $v);
        } else {
            C::t('user_setting')->insert_by_skey($k, $v);
        }
    }
    exit('success');
} elseif ($do == 'infopanelopen') {
    $infopanelopen = intval($_GET['infopanelopen']);
    $settinginfo = C::t('user_setting')->fetch_by_skey('infoPanelOpened');
    if (isset($settinginfo)) {
        C::t('user_setting')->update_by_skey('infoPanelOpened', $infopanelopen);
    } else {
        C::t('user_setting')->insert_by_skey('infoPanelOpened', $infopanelopen);
    }
    exit('success');
}
