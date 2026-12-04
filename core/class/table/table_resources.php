<?php
if (!defined('IN_DZZ')) {
    exit('Access Denied');
}

class table_resources extends dzz_table {
    public $noperm = false;

    public function __construct() {

        $this->_table = 'resources';
        $this->_pk = 'rid';
        $this->_pre_cache_key = 'resources_';
        $this->_cache_ttl = 60 * 60;

        parent::__construct();
    }

    public function insert_data($data, $rid = '') {
        $data['rid'] = $rid ?: self::create_id();
        if (parent::insert($data)) {
            return $data['rid'];
        }
        return false;
    }

    //生成主键rid
    public function create_id() {
        $microtime = microtime();
        list($msec, $sec) = explode(' ', $microtime);
        $msec = $msec * 1000000;
        return md5($sec . $msec . random(6));
    }

    public function update_by_pfids($pfids, $setarr) {
        if (!is_array($pfids)) $pfids = (array)$pfids;
        $rids = [];
        foreach (DB::fetch_all("select rid from %t where pfid in(%n)", ['resources', $pfids]) as $v) {
            $rids[] = $v['rid'];
        }
        return self::update_by_rid($rids, $setarr);
    }

    public function rename_by_rid($rid, $newname, $sid = '') {
        global $_G;
        $uid = $_G['uid'];
        if (!$infoarr = $this->fetch_info_by_rid($rid)) {
            return ['error' => lang('file_not_exist')];
        }
        $cachkey = 'resourcesdata_' . $rid;
        $updatepath = false;
        if ($infoarr['type'] == 'folder') {
            $updatepath = true;
        }
        if ($sid) $infoarr['sid'] = $sid;
        $fid = $infoarr['pfid'];
        if (!perm_check::checkperm('rename', $infoarr)) {
            return ['error' => lang('file_edit_no_privilege')];
        }
        if (self::update_by_rid($rid, ['name' => $newname])) {
            $position = C::t('resources_path')->fetch_pathby_pfid($fid);
            $position = preg_replace('/dzz:(.+?):/', '', $position);
            if ($updatepath) {
                C::t('folder')->update($infoarr['oid'], ['fname' => $newname]);
                C::t('resources_path')->update_path_by_fid($infoarr['oid'], $newname);
            }
            //更新属性表数据
            C::t('resources_attr')->update_by_skey($rid, $infoarr['vid'], ['title' => $newname]);
            //更新缓存
            $this->clear_cache($cachkey);
            $statisdata = [
                'uid' => $_G['uid'],
                'edits' => 1,
                'editdateline' => TIMESTAMP
            ];
            C::t('resources_statis')->add_statis_by_rid($rid, $statisdata);
            $hash = C::t('resources_event')->get_showtpl_hash_by_gpfid($infoarr['pfid'], $infoarr['gid']);
            $eventdata = ['username' => $_G['username'], 'position' => $position, 'filename' => $infoarr['name'], 'newfilename' => $newname, 'hash' => $hash];
            if ($sid) {
                $event = 'share_rename_file';
            } else {
                $event = 'rename_file';
            }
            C::t('resources_event')->addevent_by_pfid($infoarr['pfid'], $event, 'rename', $eventdata, $infoarr['gid'], $rid, $infoarr['name']);
            $this->clear_cache($cachkey);
            return ['newname' => $newname];
        }
        return ['error' => lang('rechristen_error')];
    }

    //查询文件表基础信息 $notisdelete是否是已删除
    public function fetch_info_by_rid($rid, $notisdelete = false) {
        if (!$data = parent::fetch($rid)) return false;
        if ($notisdelete) {
            if ($data['isdelete'] > 0) return false;
        }
        return $data;
    }

    //检查目录权限 如删除,复制,剪切
    public function check_folder_perm($icoarr, $action, $isdelete = false) {
        global $_G;
        if ($action == 'cut') $action = 'delete';
        //获取文件夹fid集合
        $fids = C::t('resources_path')->fetch_folder_containfid_by_pfid($icoarr['oid']);
        $rids = [];
        $resources = [];
        $extrasql = '';
        if (!$isdelete) {
            $extrasql = ' and isdelete < 1 ';
        }
        //获取当前文件下所有下级rid
        foreach (DB::fetch_all("select * from %t where (oid in(%n) or pfid in(%n)) and rid != %s $extrasql", [$this->_table, $fids, $fids, $icoarr['rid']]) as $v) {
            $rids[] = $v['rid'];
            if ($v['type'] == 'folder' || $v['sperm'] > 0) {//只获取文件夹和设置了文件权限的文件
                $resources[] = $v;
            }
        }
        $index = array_search($icoarr['oid'], $fids);
        unset($fids[$index]);
        $ridnum = count($rids);
        $fidnum = count($fids);
        if ($icoarr['gid'] > 0) {
            $folderinfo = C::t('folder')->fetch($icoarr['oid']);
            //判断目录是否为空，为空则不判断当前目录权限
            if ($ridnum) {
                if (perm_check::checkperm_Container($icoarr['pfid'], $action . '2') || ($_G['uid'] == $folderinfo['uid'] && perm_check::checkperm_Container($icoarr['pfid'], $action . '1'))) {
                    if (!perm_check::checkperm_Container($icoarr['oid'], $action . '2') && !($_G['uid'] == $folderinfo['uid'] && perm_check::checkperm_Container($icoarr['oid'], $action . '1'))) return ['error' => lang('has_no_privilege_file') . '：' . $icoarr['name']];
                } else {
                    return ['error' => lang('has_no_privilege_file') . '：' . $icoarr['name']];
                }
            } else {
                //判断是否具有上级删除权限
                if (!perm_check::checkperm_Container($icoarr['pfid'], $action . '2') && !($_G['uid'] == $folderinfo['uid'] && perm_check::checkperm_Container($icoarr['pfid'], $action . '1'))) {
                    return ['error' => lang('has_no_privilege_file') . '：' . $icoarr['name']];
                }
            }
            
            // 子资源权限校验
            if (count($resources)) {
                foreach ($resources as $v) {
                    if (!perm_check::checkperm($action, $v)) {
                        return ['error' => lang('has_no_privilege_file') . '：' . $v['name']];
                    }
                }
            }
        } else {
            // 个人网盘：仅校验父级
            if (!perm_check::checkperm_Container($icoarr['pfid'], $action)) {
                return ['error' => lang('has_no_privilege_file') . '：' . $icoarr['name']];
            }
        }
        return [$icoarr['oid'], $ridnum, $fidnum, $fids, $rids];
    }

    //删除文件(移动文件到回收站)
    public function recyle_by_rid($rid) {
        global $_G;
        $uid = $_G['uid'];
        $rid = trim($rid);
        $dels = [];
        //判断文件是否存在
        if (!$infoarr = parent::fetch($rid)) {
            return false;
        }
        $setarr = [
            'pfid' => -1,
            'isdelete' => 1,
            'deldateline' => TIMESTAMP
        ];
        $setarr1 = [
            'isdelete' => 1,
            'deldateline' => TIMESTAMP
        ];
        //如果删除的是文件夹
        if ($infoarr['type'] == 'folder') {
            $result = self::check_folder_perm($infoarr, 'delete');
            if ($result['error']) {
                return ['error' => $result['error']];
            } else {
                list($currentfid, $ridnum, $fidnum, $fids, $rids) = $result;
            }
            if (self::update_by_rid($rid, $setarr)) {
                $infoarr['deldateline'] = $setarr['deldateline'];
                $infoarr['isdelete'] = $setarr['isdelete'];
                //更改下级目录删除状态
                if ($ridnum) self::update_by_rid($rids, $setarr1);
                //查询回收站是否有相同数据，如果有合并回收站数据
                if ($recyledata = C::t('resources_recyle')->fetch_by_rid($infoarr['rid'])) {
                    if (C::t('folder')->update($currentfid, $setarr)) {
                        if ($fidnum) DB::update('folder', $setarr1, 'fid in(' . dimplode($fids) . ')');
                        DB::update('resources_recyle', ['deldateline' => $infoarr['deldateline'], 'uid' => $uid], ['id' => $recyledata['id']]);
                    } else {
                        if ($ridnum) DB::update($this->table, ['isdelete' => 0, 'deldateline' => 0, 'pfid' => $infoarr['pfid']], 'rid in(' . dimplode($rids) . ')');
                        self::update_by_rid($rid, ['isdelete' => 0, 'deldateline' => 0, 'pfid' => $infoarr['pfid']]);
                        return ['error' => lang('do_failed')];
                    }
                } else {
                    if (C::t('folder')->update($currentfid, $setarr)) {
                        if ($fidnum) DB::update('folder', $setarr1, 'fid  in(' . dimplode($fids) . ')');
                        C::t('resources_recyle')->insert_data($infoarr);
                    } else {
                        if ($ridnum) self::update_by_rid($rids, ['isdelete' => 0, 'deldateline' => 0, 'pfid' => $infoarr['pfid']]);
                        self::update_by_rid($rid, ['isdelete' => 0, 'deldateline' => 0, 'pfid' => $infoarr['pfid']]);
                        return ['error' => lang('do_failed')];
                    }
                }

            }
            $dels[] = $rid;
        } else {
            //文件权限判断
            if (!perm_check::checkperm('delete', $infoarr)) {
                return ['error' => lang('file_delete_no_privilege')];
            }
            if (DB::result_first("select count(*) from %t where rid = %s", ['resources_recyle', $rid])) {
                return ['error' => lang('file_isdelete_in_recycle')];
            }
            //执行删除
            if (self::update_by_rid($rid, $setarr)) {
                //修改分享表状态
                C::t('shares')->change_by_rid($rid);
                $infoarr['deldateline'] = $setarr['deldateline'];
                $infoarr['isdelete'] = $setarr['isdelete'];
                //数据放入回收站表
                if (C::t('resources_recyle')->insert_data($infoarr)) {
                    $dels[] = $rid;
                } else {//放入回收站失败处理
                    self::update_by_rid($rid, ['isdelete' => 0, 'deldateline' => 0, 'pfid' => $infoarr['pfid']]);
                }
            }
        }

        return $dels;
    }

    /*返回1，正常删除，需删除附属表数据，返回2，非删除状态内容，只删除回收站表数据，返回3删除失败
     *$force=>是否彻底删除(即是否强制删除非删除状态文件)
     *  */
    public function deletesourcedata($resource, $force = false) {
        $type = $resource['type'];
        $oid = $resource['oid'];
        switch ($type) {
            case 'folder':
                return C::t('folder')->delete_by_fid($oid, $force);
            case 'link':
                C::t('collect')->delete_by_cid($oid);
                return 1;
            case 'user':
            case 'pan':
            case 'storage':
            case 'app':
                return 1;
            default :
                if (!$resource['vid']) {
                    C::t('attachment')->delete_by_aid($resource['aid']);
                }
                return 1;
        }
    }

    public function delete_by_rid($rid, $force = false) { //删除图标
        global $_G;
        $cachekey = 'resourcesdata_' . $rid;
        $data = self::getsourcedata($rid);
        $status = self::deletesourcedata($data, $force);
        //删除相关数据
        if ($status == 1) {
            //刪除属性表数据
            C::t('resources_attr')->delete_by_rid($rid);
            //删除元数据表数据
            C::t('resources_meta')->delete_by_rid($rid);
            //删除事件表数据
            C::t('resources_event')->delete_by_rid($rid);
            //删除标签表数据
            C::t('resources_tag')->delete_by_rid($rid);
            //删除回收站数据
            C::t('resources_recyle')->delete_by_rid($rid);
            //删除版本表数据
            if ($data['vid']) {
                C::t('resources_version')->delete_by_rid($rid);
            }
            //删除收藏表数据
            C::t('resources_collect')->delete_by_rid($rid);
            //删除统计表数据
            C::t('resources_statis')->delete_by_rid($rid);
            //删除resources表数据
            if (parent::delete($rid)) {
                //处理删除后空间大小
                if (!$data['vid'] && $data['size']) {//更新空间大小
                    SpaceSize(-$data['size'], $data['gid'], true, $data['uid']);
                }
                //记录删除事件
                $hash = C::t('resources_event')->get_showtpl_hash_by_gpfid($data['pfid'], $data['gid']);
                $eventdata = ['username' => $_G['username'], 'position' => $data['relpath'], 'filename' => $data['name'], 'hash' => $hash];
                C::t('resources_event')->addevent_by_pfid($data['pfid'], 'finallydel_file', 'finallydelete', $eventdata, $data['gid'], $rid, $data['name']);
                $this->clear_cache($cachekey);
                return true;
            } else {
                return false;
            }
        } elseif ($status == 2) {
            $this->clear_cache($cachekey);
            //删除回收站数据
            C::t('resources_recyle')->delete_by_rid($rid);
        } else {
            return false;
        }

    }

    public function getsourcedata($rid) {
        //查询索引表数据
        $resourcedata = [];
        if (!$resourcedata = self::fetch($rid)) {
            return [];
        }
        //查询文件夹信息
        if ($resourcedata['type'] == 'folder') {
            $folder = C::t('folder')->fetch_by_fid($resourcedata['oid']);
            $resourcedata = array_merge($resourcedata, $folder);
            $folderattr = C::t('folder_attr')->fetch_all_folder_setting_by_fid($resourcedata['oid']);
            $resourcedata = array_merge($resourcedata, $folderattr);
        }
        //查询文件路径
        if ($path = C::t('resources_path')->fetch_pathby_pfid($resourcedata['pfid'])) {
            $resourcedata['path'] = ($resourcedata['type'] == 'folder') ? $path . $resourcedata['name'] . '/' : $path . $resourcedata['name'];
            $resourcedata['relpath'] = dirname(preg_replace('/dzz:(.+?):/', '', $resourcedata['path'])) . '/';
        }
        $vdata = [];
        if ($resourcedata['vid'] > 0) {
            $vdata = C::t('resources_version')->fetch($resourcedata['vid']);
        }
        $versiondata = [];
        if ($vdata) {
            $versiondata = [
                'dateline' => $vdata['dateline'],//文件修改时间
            ];
        }
        //查询文件属性信息
        $attrdata = C::t('resources_attr')->fetch_by_rid($rid, $resourcedata['vid']);
        $resourcedata = array_merge($resourcedata, $attrdata);

        $resourcedata = array_merge($resourcedata, $versiondata);

        if ($resourcedata['aid']) {//查询附件数据
            $attachment = C::t('attachment')->fetch($resourcedata['aid']);
            //附件表上传时间和文件创建时间字段名称冲突
            $attachment['olddateline'] = $attachment['dateline'];
            unset($attachment['dateline']);
            $resourcedata = array_merge($resourcedata, $attachment);
        }
        return $resourcedata;
    }

    public function fetch_by_rid($rid, $isfilter = false, $preview = false, $sid = false) { //返回一条数据同时加载资源表数据
        global $_G;
        $cachekey = 'resourcesdata_' . $rid;
        if ($data = $this->fetch_cache($cachekey)) {
            $data['preview'] = $preview;
            $data['sid'] = $sid;
            // 因为每个用户的权限可能不同，所以该参数用实时数据
            $data['sperm'] = perm_check::getridPerm(['rid' => $data['rid'], 'uid' => $data['uid'], 'sperm' => $data['sperm'], 'perm' => $data['perm'], 'pfid' => $data['pfid'], 'gid' => $data['gid']]);
            if (!$data['perm']) $data['perm'] = $data['sperm'];
            if ($isfilter) {
                unset($data['attachment']);
            }
            return $data;
        }
        $data = [];
        if (!$data = self::getsourcedata($rid)) {
            return [];
        }
        $apath = $data['aid'] ? dzzencode('attach::' . $data['aid']) : '';
        $data['size'] = isset($data['size']) ? $data['size'] : 0;
        if ($data['type'] == 'image') {
            $data['img'] = DZZSCRIPT . '?mod=io&op=thumbnail&size=small&path=' . $apath;
            $data['url'] = DZZSCRIPT . '?mod=io&op=thumbnail&size=large&path=' . $apath;
        } elseif ($data['type'] == 'attach' || $data['type'] == 'document') {
            $data['img'] = isset($data['img']) ? $data['img'] : geticonfromext($data['ext'], $data['type']);
            $data['url'] = DZZSCRIPT . '?mod=io&op=getStream&path=' . $apath;
        } elseif ($data['type'] == 'shortcut') {
            $data['ttype'] = $data['tdata']['type'];
            $data['ext'] = $data['tdata']['ext'];
        } elseif ($data['type'] == 'folder') {
            $relativepath = str_replace(':', '', strrchr($data['path'], ':'));
            $data['position'] = substr($relativepath, 0, strlen($relativepath) - 1);
            $data['fsize'] = 0;
            $data['img'] = $data['img'] ?: 'dzz/images/default/system/' . $data['flag'] . '.png';
        } else {
            $data['img'] = isset($data['img']) ? $data['img'] : geticonfromext($data['ext'], $data['type']);
        }
        if ($data['appid']) {
            $imgs = C::t('app_market')->fetch_appico_by_appid($data['appid']);
            $data['img'] = ($imgs) ? 'data/attachment/' . $imgs : geticonfromext($data['ext'], $data['type']);
        }
        if (empty($data['name'])) $data['name'] = $data['title'];
        $data['url'] = isset($data['url']) ? replace_canshu($data['url']) : '';
        $data['ftype'] = getFileTypeName($data['type'], $data['ext']);
        $data['fdateline'] = dgmdate($data['dateline'], 'Y-m-d H:i:s');
        $data['fsize'] = formatsize($data['size']);
        $data['ffsize'] = lang('property_info_size', ['fsize' => formatsize($data['size']), 'size' => $data['size']]);
        if(empty($data['relativepath'])) $data['relativepath'] = $data['path'] ?: '';
        if(empty($data['relpath'])) $data['relpath'] = dirname(preg_replace('/dzz:(.+?):/', '', $data['relativepath'])) . '/';
        $data['path'] = $data['rid'];
        $data['bz'] = '';
        $data['preview'] = $preview;
        $data['sid'] = $sid;
        $data['collect'] = C::t('resources_collect')->fetch_by_rid($rid, $_G['uid']);
        if ($data['remote'] > 1) $data['rbz'] = io_remote::getBzByRemoteid($data['remote']);
        $data['shareid'] = C::t('shares')->fetch_by_shareid($rid);
        //增加安全相关的路径
        $data['dpath'] = dzzencode($data['path']);
        $data['apath'] = $data['aid'] ? $apath : $data['dpath'];
        $data['sperm'] = perm_check::getridPerm(['rid' => $data['rid'], 'uid' => $data['uid'], 'sperm' => $data['sperm'], 'perm' => $data['perm'], 'pfid' => $data['pfid'], 'gid' => $data['gid']]);
        if (!$data['perm']) $data['perm'] = $data['sperm'];
        Hook::listen('filter_resource_rid', $data);//数据过滤挂载点
        $icon = C::t('resources_meta')->fetch_by_key($data['rid'], 'icon', true);
        if ($icon) {//自定义封面优先级高于挂载点
            $data['img'] = $icon;
            $data['iconaid'] = $icon;
        }
        $this->store_cache($cachekey, $data);
        if ($isfilter) {
            unset($data['attachment']);
        }
        return $data;
    }

    //查询目录文件数,$getversion =>是否获取版本数据
    public function get_contains_by_fid($fid, $getversion = true, $dirs = true) {
        $contains = ['size' => 0, 'contain' => [0, 0]];
        $results = [];

        if ($dirs) {
            // 获取包含所有子目录的fid
            $pfids = C::t('resources_path')->fetch_folder_containfid_by_pfid($fid);
        } else {
            // 只获取当前目录下的直接子项
            $pfids = [$fid];
        }

        foreach (DB::fetch_all("select r.rid,r.vid,r.oid,r.size as primarysize,r.type,r.pfid,v.size from %t r 
        left join %t v on r.rid=v.rid where r.pfid in (%n) and r.isdelete < 1", [$this->_table, 'resources_version', $pfids]) as $v) {
            if (!isset($results[$v['rid']])) {
                $results[$v['rid']] = $v;
            } else {
                $results[$v['rid']]['size'] += intval($v['size']);
            }
        }

        foreach ($results as $value) {
            if ($getversion) {
                $contains['size'] += ($value['size'] > 0) ? $value['size'] : $value['primarysize'];
            } else {
                $contains['size'] += $value['primarysize'];
            }
            if ($value['type'] == 'folder' && $fid != $value['oid']) {
                $contains['contain'][1] += 1;
            } else {
                $contains['contain'][0] += 1;
            }
        }
        return $contains;
    }

    //查询文件对应的rid
    public function fetch_rid_by_fid($fid) {
        return DB::result_first("select rid from %t where oid = %d and `type` = 'folder' ", [$this->_table, $fid]);
    }

    public function fetch_all_by_pfid($pfid, $conditions = [], $limit = 0, $orderby = '', $order = '', $start = 0, $count = false, $sid = false, $isfilter = false, $withTotal = false) {
        if (!$pfid) return [];
        global $_G;
        $wheresql = ' 1 ';
        $where = [];
        $para = [$this->_table];
        $where[] = ' isdelete < 1 ';
        $mustdition = '';
        $isread = true;
        //解析搜索条件
        if ($conditions && is_string($conditions)) {//字符串条件语句
            $wheresql .= $conditions;
        } elseif (is_array($conditions)) {
            foreach ($conditions as $k => $v) {
                if (!is_array($v)) {
                    if ($k == 'mustdition') {
                        $mustdition = $v;
                    } else {
                        $connect = 'and';
                        $wheresql .= $connect . ' `' . $k . "` = '" . $v . "' ";
                    }
                } else {
                    $relative = isset($v[1]) ? $v[1] : '=';
                    $connect = isset($v[2]) ? $v[2] : 'and';
                    if ($relative == 'in') {
                        $wheresql .= $connect . "  `" . $k . "` " . $relative . " (" . dimplode($v[0]) . ") ";
                    } elseif ($relative == 'not in') {
                        $wheresql .= $connect . "  `" . $k . "` " . $relative . " (" . dimplode($v[0]) . ") ";
                    } elseif ($relative == 'stringsql') {
                        $wheresql .= $connect . " " . $v[0] . " ";
                    } elseif ($relative == 'like') {
                        $wheresql .= $connect . " " . $k . " like %s ";
                        $para[] = '%' . $v[0] . '%';
                    } else {
                        $wheresql .= $connect . " `" . $k . "` " . $relative . " '" . $v[0] . "' ";
                    }
                }
            }
        }
        if (is_array($pfid)) {
            $arr = [];
            $pfid = array_unique($pfid);//去重
            foreach ($pfid as $fid) {
                $temp = ['pfid = %d'];
                $para[] = $fid;
                if (!$sid) {
                    if ($folder = C::t('folder')->fetch_folderinfo_by_fid($fid)) {
                        $where1 = [];
                        if ($folder['gid'] > 0) {
                            $folder['perm'] = perm_check::getPerm($folder['fid']);
                            if ($folder['perm'] > 0) {
                                if (perm_binPerm::havePower('read2', $folder['perm'])) {
                                    $where1[] = "1";
                                } elseif (perm_binPerm::havePower('read1', $folder['perm'])) {
                                    $where1[] = "uid='{$_G['uid']}'";
                                }
                            }
                            $isread = perm_check::checkgroupPerm($folder['gid'], 'admin');
                            $where1 = array_filter($where1);
                            if (!empty($where1)) $temp[] = "(" . implode(' OR ', $where1) . ")";
                            else $temp[] = "0";
                        } else {
                            if (empty($_G['uid']) || !preg_match('/^dzz:uid_(\d+):/', $folder['path'], $matches) || $matches[1] != $_G['uid']) {
                                $temp[] = "0";
                            }
                        }
                    }
                }
                $arr[] = '(' . implode(' and ', $temp) . ')';
                unset($temp);
            }
            if ($arr) $where[] = '(' . implode(' OR ', $arr) . ')';
        } elseif ($pfid) {
            $temp = ['pfid= %d'];
            $para[] = $pfid;
            if (!$sid) {
                if ($folder = C::t('folder')->fetch_folderinfo_by_fid($pfid)) {
                    $where1 = [];
                    if ($folder['gid'] > 0) {
                        $folder['perm'] = perm_check::getPerm($folder['fid']);
                        if ($folder['perm'] > 0) {
                            if (perm_binPerm::havePower('read2', $folder['perm'])) {
                                $where1[] = "1 = 1";
                            } elseif (perm_binPerm::havePower('read1', $folder['perm'])) {
                                $where1[] = "uid='{$_G['uid']}'";
                            }
                        }
                        $isread = perm_check::checkgroupPerm($folder['gid'], 'admin');
                        $where1 = array_filter($where1);
                        if ($where1) $temp[] = "(" . implode(' OR ', $where1) . ")";
                        else $temp[] = "0";
                    } else {
                        if (empty($_G['uid']) || !preg_match('/^dzz:uid_(\d+):/', $folder['path'], $matches) || $matches[1] != $_G['uid']) {
                            $temp[] = "0";
                        }
                    }
                }
            }
            $where[] = '(' . implode(' and ', $temp) . ')';
            unset($temp);
        }
        if (!$isread) {
            $userPerm = perm_check::getuserPerm();
            $powerArr = perm_binPerm::getPowerArr();
            $read1Bit = $powerArr['read1'];
            $read2Bit = $powerArr['read2'];
            $readBits = $read1Bit | $read2Bit;

            // 普通成员文件权限逻辑：
            // 1. sperm = 0：继承文件夹权限
            // 2. sperm > 0：检查文件自身权限与用户权限的合并结果
            //    - 如果有read2权限：可以读取所有文件
            //    - 如果只有read1权限：只能读取自己的文件
            $where[] = "(sperm = 0 OR 
                  (sperm > 0 AND 
                   (((sperm & $userPerm) & $read2Bit) > 0 OR 
                    (((sperm & $userPerm) & $read1Bit) > 0 AND uid = '{$_G['uid']}'))
                  )
                 )";
        }
        if ($mustdition) $wheresql = '(' . $wheresql . $mustdition . ')';
        if ($where) $wheresql .= ' and ' . implode(' AND ', $where);
        if ($count) return DB::result_first("SELECT COUNT(*) FROM %t where $wheresql ", $para);
        $ordersql = '';
        if (is_array($orderby)) {
            foreach ($orderby as $key => $value) {
                $orderby[$key] = $value . ' ' . $order;
            }
            $ordersql = ' ORDER BY ' . implode(',', $orderby);
        } elseif ($orderby) {
            if ($orderby == 'name') {
                $ordersql = " ORDER BY convert(name,UNSIGNED) " . $order .
                    ",SUBSTRING_INDEX(name,'-',1) " . $order . ",convert(replace(replace(SUBSTRING_INDEX(name,'-',2),SUBSTRING_INDEX(name,'-',1),''),'-','') , UNSIGNED) " . $order .
                    ",convert(replace(replace(SUBSTRING_INDEX(name,'-',3),SUBSTRING_INDEX(name,'-',2),''),'-','') , UNSIGNED) " . $order;
            } else {
                $ordersql = ' ORDER BY ' . $orderby . ' ' . $order;
            }
        }
        $limitsql = $limit ? DB::limit($start, $limit) : '';
        $data = [];
        foreach (DB::fetch_all("SELECT rid FROM %t where $wheresql $ordersql $limitsql", $para) as $value) {
            if ($arr = self::fetch_by_rid($value['rid'], '', false, $sid)) {
                if ($sid) {
                    $arr['dpath'] = dzzencode('sid:' . $sid . '_' . $value['rid']);
                    unset($arr['relativepath'], $arr['relpath'], $arr['realpath'], $arr['position']);
                }
                if ($isfilter && isset($arr['attachment'])) {
                    unset($arr['attachment']);
                }
                $data[$value['rid']] = $arr;
            }
        }
        if ($withTotal) {
            $total = DB::result_first("SELECT COUNT(*) FROM %t where $wheresql ", $para);
            return ['data' => $data, 'total' => $total];
        }
        return $data;
    }

    //查询群组下的文件、文件夹信息
    /*public function fetch_all_by_gid($gid)
    {
        $gid = intval($gid);
        if ($folderinfo = C::t('folder')->fetch_folderinfo_by_gid($gid)) {
            return self::fetch_by_pfid($folderinfo['fid']);
        }
    }*/

    //查询目录下所有文件基本信息
    public function fetch_basicinfo_by_pfid($pfid) {
        $pfid = intval($pfid);
        return DB::fetch_all("select * from %t where pfid = %d", [$this->_table, $pfid]);
    }

    //查询目录下的文件信息
    public function fetch_by_pfid($pfid, $uid = '', $checkperm = true) {
        $currentuid = getglobal('uid');
        $pfid = intval($pfid);
        $where = " pfid = %d";
        $param = [$this->_table, $pfid];
        $datainfo = [];
        if ($uid) {
            $where .= " and uid = %d";
            $param[] = $uid;
        }
        $path = C::t('resources_path')->fetch_pathby_pfid($pfid);
        foreach (DB::fetch_all("select * from %t where $where and isdelete < 1 order by dateline desc", $param) as $k => $value) {
            if ($checkperm) {
                if ($value['type'] == 'folder' || $value['sperm'] > 0) {
                    if ($checkperm == 'download') {
                        if (!perm_check::checkperm('download', $value)) continue;
                    } elseif ($checkperm == 'copy') {
                        if (!perm_check::checkperm('copy', $value)) continue;
                    } else {
                        if (!perm_check::checkperm('read', $value)) continue;
                    }
                }
            }
            $value['path'] = $path . $value['name'] . ($value['type'] == 'folder' ? '/' : '');//路径
            $data = C::t('resources_attr')->fetch_by_rid($value['rid'], $value['vid']);
            $data['collect'] = C::t('resources_collect')->fetch_by_rid($value['rid'], $currentuid);
            $datainfo[$k] = $value;
            $datainfo[$k] = array_merge($datainfo[$k], $data);
            if (!isset($datainfo[$k]['img'])) {
                if ($datainfo[$k]['type'] == 'folder') {
                    $datainfo[$k]['img'] = './dzz/images/extimg/folder.png';
                } elseif ($datainfo[$k]['type'] == 'image') {
                    $datainfo[$k]['img'] = DZZSCRIPT . '?mod=io&op=thumbnail&size=small&path=' . dzzencode('attach::' . $datainfo[$k]['aid']);
                } else {
                    $datainfo[$k]['img'] = './dzz/images/extimg/' . $datainfo[$k]['ext'] . '.png';
                }
            }
            $datainfo[$k]['taginfo'] = C::t('resources_tag')->fetch_tag_by_rid($value['rid']);
            $datainfo[$k]['dpath'] = dzzencode($value['rid']);
            $datainfo[$k]['fsize'] = formatsize($value['size']);
        }
        return $datainfo;
    }

    //查询目录下的rid
    public function fetch_rids_by_pfid($pfid, $uid = '', $checkperm = true) {
        $currentuid = getglobal('uid');
        $pfid = intval($pfid);
        $where = " pfid = %d";
        $param = [$this->_table, $pfid];
        $datainfo = [];
        if ($uid) {
            $where .= " and uid = %d";
            $param[] = $uid;
        }
        foreach (DB::fetch_all("select * from %t where $where and isdelete < 1 order by dateline desc", $param) as $k => $value) {
            if ($checkperm) {
                if ($value['type'] == 'folder' || $value['sperm'] > 0) {
                    if ($checkperm == 'download') {
                        if (!perm_check::checkperm('download', $value)) continue;
                    } elseif ($checkperm == 'copy') {
                        if (!perm_check::checkperm('copy', $value)) continue;
                    } else {
                        if (!perm_check::checkperm('read', $value)) continue;
                    }
                }
            }
            $datainfo[] = $value['rid'];
        }
        return $datainfo;
    }

    //通过rid更新数据
    public function update_by_rid($rid, $setarr) {
        if (isset($setarr['name'])) {//如果需要修改文件名但文件名为空则返回false
            if (!$setarr['name']) return false;
        }
        if (!is_array($rid)) $rid = (array)$rid;
        if (parent::update($rid, $setarr)) {
            foreach ($rid as $v) {
                $cachekey = 'resourcesdata_' . $v;
                $this->clear_cache($cachekey);
            }
        }
        return true;
    }

    //查询某目录下的所有文件夹
    public function fetch_folder_by_pfid($fid, $numselect = false) {
        return DB::fetch_all("select * from %t where pfid = %d and `type` = %s and isdelete < 1 ", [$this->_table, $fid, 'folder']);
    }

    public function fetch_folder_num_by_pfid($fid) {
        return DB::result_first("select count(*) from %t where pfid = %d and `type` = %s and deldateline < 1", [$this->_table, $fid, 'folder']);
    }

    //通过rid获取属性信息
    public function get_property_by_rid($rids, $contains = true, $realpath = '',$checkperm = true) {
        global $_G;
        $uid = $_G['uid'];
        $wheresql = " where r.rid in(%n) ";
        $param = [$this->_table, 'folder', 'resources_path', $rids];
        if (!is_array($rids)) $rids = (array)$rids;
        if (count($rids) > 1) {
            //获取文件基本信息
            $fileinfos = DB::fetch_all("select r.*,f.perm_inherit,p.path from %t  r left join %t f on r.pfid = f.fid left join %t p  on p.fid = r.pfid $wheresql", $param);
            if (!$fileinfos) {
                return ['error' => lang('no_privilege')];
            }
            $fileinfo = [];
            $tmpinfo = [];
            foreach ($fileinfos as $v) {
                $tmpinfo['rids'][] = $v['rid'];
                $tmpinfo['names'][] = $v['name'];
                $tmpinfo['pfid'][] = $v['pfid'];
                $tmpinfo['ext'][] = ($v['ext']) ?: $v['type'];
                $tmpinfo['type'][] = $v['type'];
                $tmpinfo['username'][] = $v['username'];
                $tmpinfo['realpath'][] = $v['path'];
            }
            $fileinfo['ismulti'] = count($rids);//是否是多选
            $fileinfo['name'] = getstr(implode(',', array_unique($tmpinfo['names'])), 60);
            //判断文件归属
            $fileinfo['username'] = (count(array_unique($tmpinfo['username'])) > 1) ? lang('more_member_owner') : $tmpinfo['username'][0];

            //判断是否在同一文件夹下
            if (count(array_unique($tmpinfo['pfid'])) > 1) {
                $fileinfo['realpath'] = lang('more_folder_position');
            } else {
                if ($realpath) {
                    // 获取两个路径的开头部分
                    $prefixLength = strlen($realpath);
                    if (substr($tmpinfo['realpath'][0], 0, $prefixLength) === $realpath) {
                        // 去掉相同的开头部分
                        $newPath = substr($tmpinfo['realpath'][0], $prefixLength);
                        // 组成新的值，并加上“全部文件”
                        $fileinfo['realpath'] = '全部文件/' . $newPath;
                    } else {
                        $fileinfo['realpath'] = '/';
                    }
                } else {
                    $fileinfo['realpath'] = lang('all_positioned') . preg_replace('/dzz:(.+?):/', '', $tmpinfo['realpath'][0]);
                }
            }
            $fileinfo['rid'] = implode(',', $tmpinfo['rids']);
            //判断文件类型是否相同
            $judgesecond = false;
            if (count(array_unique($tmpinfo['ext'])) > 1) {
                $fileinfo['ftype'] = lang('more_file_type');
                $judgesecond = true;

            } else {
                $fileinfo['ftype'] = lang('louis_vuitton') . $tmpinfo['ext'][0] . lang('type_of_file');
            }
            if (in_array('', $tmpinfo['ext']) || $judgesecond) {
                if (count(array_unique($tmpinfo['type'])) > 1) {
                    $fileinfo['ftype'] = lang('more_file_type');
                } else {
                    $fileinfo['ftype'] = lang('louis_vuitton') . lang($tmpinfo['type'][0]) . lang('typename_attach');
                }
            }

            if ($contains) {
                //文件大小和文件个数信息
                $fsize = lang('calculating');
                $fileinfo['fsize'] = $fsize;
                $fileinfo['ffsize'] = $fsize;
                $fileinfo['contain'] = $fsize;
                $fileinfo['getcontains'] = true;
            }
            $fileinfo['img'] = '/dzz/explorer/images/ic-files.png';

            unset($tmpinfo);
        } else {//单个文件信息
            //文件基本信息
            $fileinfo = DB::fetch_first("select r.*,f.perm_inherit,p.path from %t r 
            left join %t f on r.pfid = f.fid left join %t p on r.pfid = p.fid $wheresql", $param);
            if (!$fileinfo) {
                return ['error' => lang('no_privilege')];
            }
            if ($checkperm && !perm_check::checkperm('read', $fileinfo)) {
                return ['error' => lang('file_read_no_privilege')];
            }
            //位置信息
            if ($realpath) {
                // 获取两个路径的开头部分
                $prefixLength = strlen($realpath);
                if (substr($fileinfo['path'], 0, $prefixLength) === $realpath) {
                    // 去掉相同的开头部分
                    $newPath = substr($fileinfo['path'], $prefixLength);
                    // 组成新的值，并加上“全部文件”
                    $fileinfo['realpath'] = '全部文件/' . $newPath;
                } else {
                    $fileinfo['realpath'] = '/';
                }
            } else {
                $fileinfo['realpath'] = preg_replace('/dzz:(.+?):/', '', $fileinfo['path']);
            }
            //编辑权限信息
            $fileinfo['editperm'] = 0;
            if (perm_check::checkperm('edit', $fileinfo)) {
                $fileinfo['editperm'] = 1;
            }
            if ($_G['adminid'] == 1) {
                $fileinfo['editperm'] = 4;
            } elseif ($fileinfo['uid'] == $_G['uid'] && $fileinfo['editperm'] == 1) {
                $fileinfo['editperm'] = 2;
            } elseif ($fileinfo['gid'] && perm_check::checkgroupPerm($fileinfo['gid'], 'admin')) {
                $fileinfo['editperm'] = 3;
            }

            //文件图标信息
            $fileinfo['dpath'] = dzzencode($fileinfo['rid']);
            if ($fileinfo['type'] == 'folder') {
                $fileinfo['isfolder'] = true;
                $fileinfo['isgroup'] = $fileinfo['flag'] == 'organization';
                $fileinfo['img'] = 'dzz/images/default/system/' . $fileinfo['flag'] . '.png';
            } elseif ($fileinfo['type'] == 'image') {
                $fileinfo['img'] = DZZSCRIPT . '?mod=io&op=thumbnail&size=small&path=' . $fileinfo['dpath'];
            } else {
                $fileinfo['img'] = geticonfromext($fileinfo['ext'], $fileinfo['type']);
            }
            if ($contains) {
                //文件大小信息
                if ($fileinfo['type'] == 'folder') {
                    $fsize = lang('calculating');
                    $fileinfo['fsize'] = $fsize;
                    $fileinfo['ffsize'] = $fsize;
                    $fileinfo['contain'] = $fsize;
                    $fileinfo['getcontains'] = true;
                } elseif($fileinfo['type'] == 'link') {
                    $fileinfo['url'] = C::t('resources_attr')->fetch_by_key($fileinfo['rid'], $fileinfo['vid'],'url',true);
                } else {
                    $fileinfo['fsize'] = formatsize($fileinfo['size']);
                    $fileinfo['ffsize'] = lang('property_info_size', ['fsize' => formatsize($fileinfo['size']), 'size' => $fileinfo['size']]);
                }
                //文件统计信息
                $filestatis = C::t('resources_statis')->fetch_by_rid($rids[0]);
                $fileinfo['opendateline'] = ($filestatis['opendateline']) ? dgmdate($filestatis['opendateline'], 'Y-m-d H:i:s') : dgmdate($fileinfo['dateline'], 'Y-m-d H:i:s');
                $fileinfo['editdateline'] = ($filestatis['editdateline']) ? dgmdate($filestatis['editdateline'], 'Y-m-d H:i:s') : dgmdate($fileinfo['dateline'], 'Y-m-d H:i:s');
                if ($fileinfo['editperm']) {
                    $fileinfo['downs'] = $filestatis['downs'] ?: 0;
                    $fileinfo['views'] = $filestatis['views'] ?: 0;
                    $fileinfo['edits'] = $filestatis['edits'] ?: 0;
                }
                if($filestatis['edituid']) {
                    $fileinfo['edituid'] = $filestatis['edituid'];
                    if($filestatis['edituid'] == $_G['uid']) {
                        $fileinfo['editusername'] = lang('my_self');
                    } else {
                        $fileinfo['editusername'] = C::t('user')->fetch_by_username_uid($filestatis['edituid']);
                    }
                }
            }
            if($fileinfo['uid'] == $_G['uid']) {
                $fileinfo['username'] = lang('my_self');
            }
            $fileinfo['fdateline'] = dgmdate($fileinfo['dateline'], 'Y-m-d H:i:s');
            $fileinfo['ftype'] = getFileTypeName($fileinfo['type'], $fileinfo['ext']);
            if(!$fileinfo['fid']) {
                if($fileinfo['oid'] && $fileinfo['type'] != 'link') {//这里因为链接类型的文件oid对应的是collect表中的cid，会影响权限判断
                    $fileinfo['fid'] = $fileinfo['oid'];
                } else {
                    $fileinfo['fid'] = $fileinfo['pfid'];
                }
            }
            if ($fileinfo['isdelete'] && $fileinfo['pfid'] == -1 && $fileinfo['rid']) {
                $pathrecord = DB::result_first("select pathinfo from %t where rid = %s", ['resources_recyle', $fileinfo['rid']]);
                $fileinfo['realpath'] = preg_replace('/dzz:(.+?):/', '', $pathrecord);
            }
            Hook::listen('filter_resource_rid', $fileinfo);//数据过滤挂载点
            $icon = C::t('resources_meta')->fetch_by_key($fileinfo['rid'], 'icon', true);
            if ($icon) {//自定义封面优先级高于挂载点
                $fileinfo['img'] = $icon;
                $fileinfo['iconaid'] = $icon;
            }
        }
        return $fileinfo;
    }

    public function get_containsdata_by_rid($rids) {
        $fileinfo = [];
        if (!is_array($rids)) $rids = (array)$rids;
        if (count($rids) > 1) {
            $fileinfos = DB::fetch_all("select `type`,oid,rid,size from %t where rid in(%n)", [$this->_table, $rids]);
            $fileinfo = [];
            $tmpinfo = [];
            $infos = [];
            foreach ($fileinfos as $v) {
                $infos[$v['rid']] = $v;
                $tnpinfo['hascontain'][$v['rid']] = ($v['type'] == 'folder') ? 1 : 0;
            }
            $tmpinfo['contains'] = ['size' => 0, 'contain' => [0, 0]];
            foreach ($tnpinfo['hascontain'] as $k => $v) {
                if ($v) {
                    $tmpinfo['contains']['contain'][1] += 1;
                    $childcontains = self::get_contains_by_fid($infos[$k]['oid'], true);
                    $tmpinfo['contains']['contain'][0] += $childcontains['contain'][0];
                    $tmpinfo['contains']['contain'][1] += $childcontains['contain'][1];
                    $tmpinfo['contains']['size'] += $childcontains['size'];
                } else {
                    $tmpinfo['contains']['contain'][0] += 1;
                    $tmpinfo['contains']['size'] += $infos[$k]['size'];
                }
            }
            $fileinfo['fsize'] = formatsize($tmpinfo['contains']['size']);
            $fileinfo['ffsize'] = lang('property_info_size', ['fsize' => formatsize($tmpinfo['contains']['size']), 'size' => $tmpinfo['contains']['size']]);
            $fileinfo['contain'] = lang('property_info_contain', ['count' => $tmpinfo['contains']['contain'][0] + $tmpinfo['contains']['contain'][1], 'filenum' => $tmpinfo['contains']['contain'][0], 'foldernum' => $tmpinfo['contains']['contain'][1]]);
        } else {
            $fileinfo = DB::fetch_first("select `type`,size,oid from %t where rid=%s", [$this->_table, $rids[0]]);
            //文件类型和大小信息
            if ($fileinfo['type'] == 'folder') {
                $contaions = self::get_contains_by_fid($fileinfo['oid'], true);
                $contaions['contain'][1] += 1;
                $fileinfo['fsize'] = formatsize($contaions['size']);
                $fileinfo['ffsize'] = lang('property_info_size', ['fsize' => formatsize($contaions['size']), 'size' => $contaions['size']]);
                $fileinfo['contain'] = lang('property_info_contain', ['count' => $contaions['contain'][0] + $contaions['contain'][1], 'filenum' => $contaions['contain'][0], 'foldernum' => $contaions['contain'][1]]);
            } else {
                $fileinfo['fsize'] = formatsize($fileinfo['size']);
                $fileinfo['ffsize'] = lang('property_info_size', ['fsize' => formatsize($fileinfo['size']), 'size' => $fileinfo['size']]);
                $fileinfo['contain'] = lang('property_info_contain', ['count' => 1,'filenum' => 1, 'foldernum' => 0]);
            }
        }
        return $fileinfo;
    }

    public function get_containsdata_by_fid($fid) {
        $fileinfo = [];
        if ($fid) {
            $contaions = self::get_contains_by_fid($fid, true);
            $fileinfo['fsize'] = formatsize($contaions['size']);
            $fileinfo['ffsize'] = lang('property_info_size', ['fsize' => formatsize($contaions['size']), 'size' => $contaions['size']]);
            $fileinfo['contain'] = lang('property_info_contain', ['count' => $contaions['contain'][0] + $contaions['contain'][1], 'filenum' => $contaions['contain'][0], 'foldernum' => $contaions['contain'][1]]);
        }
        return $fileinfo;
    }
    //根据fid获取属性信息
    public function get_property_by_fid($fid, $contains = true) {
        global $_G;
        $uid = $_G['uid'];
        $fileinfo = [];
        $param = ['folder', 'resources_path', $fid];
        $fileinfo = DB::fetch_first("select f.*,p.path from %t f left join %t p on f.fid = p.fid  where f.fid = %d ", $param);
        if (!$fileinfo) {
            return ['error' => lang('no_privilege')];
        }
        if (!perm_check::checkperm('read', $fileinfo)) {
            return ['error' => lang('folder_read_no_privilege')];
        }
        $fileinfo['realpath'] = preg_replace('/dzz:(.+?):/', '', $fileinfo['path']);
        $fileinfo['name'] = $fileinfo['fname'];
        if ($fileinfo['gid'] > 0 && $fileinfo['pfid'] == 0) {
            $fileinfo['ftype'] = lang('org_or_group');
        } else {
            $fileinfo['ftype'] = lang('type_folder');
        }
        if ($contains) {
            $fsize = lang('calculating');
            $fileinfo['fsize'] = $fsize;
            $fileinfo['ffsize'] = $fsize;
            $fileinfo['contain'] = $fsize;
            $fileinfo['getcontains'] = true;
            $statis = C::t('resources_statis')->fetch_by_fid($fid);
            $fileinfo['opendateline'] = ($statis['opendateline']) ? dgmdate($statis['opendateline'], 'Y-m-d H:i:s') : '';
            $fileinfo['editdateline'] = ($statis['editdateline']) ? dgmdate($statis['editdateline'], 'Y-m-d H:i:s') : '';
        }

        //编辑权限信息
        $fileinfo['editperm'] = 0;
        if (perm_check::checkperm('edit', $fileinfo)) {
            $fileinfo['editperm'] = 1;
            $fileinfo['downs'] = $statis['downs'] ?: 0;
            $fileinfo['views'] = $statis['views'] ?: 0;
            $fileinfo['edits'] = $statis['edits'] ?: 0;
        }
        if($fileinfo['uid'] == $_G['uid']) {
            $fileinfo['username'] = lang('my_self');
        }
        $fileinfo['isfolder'] = true;
        $fileinfo['fdateline'] = ($fileinfo['dateline']) ? dgmdate($fileinfo['dateline'], 'Y-m-d H:i:s') : '';
        $fileinfo['isgroup'] = $fileinfo['flag'] == 'organization';
        return $fileinfo;
    }

    public function get_icosinfo_by_rid($rid) {
        $resourcedata = parent::fetch($rid);
        $attrdata = C::t('resources_attr')->fetch_by_rid($rid, $resourcedata['vid']);
        $data = array_merge($resourcedata, $attrdata);
        if ($data['type'] == 'image') {
            $data['img'] = DZZSCRIPT . '?mod=io&op=thumbnail&size=small&path=' . dzzencode('attach::' . $data['aid']);
        } elseif ($data['type'] == 'attach' || $data['type'] == 'document') {
            $data['img'] = geticonfromext($data['ext'], $data['type']);
        } elseif ($data['type'] == 'shortcut') {
            $data['img'] = isset($data['tdata']['img']) ? $data['tdata']['img'] : geticonfromext($data['tdata']['ext'], $data['tdata']['type']);
        } elseif ($data['type'] == 'folder') {
            $data['img'] = $data['img'] ?: 'dzz/images/default/system/' . $data['flag'] . '.png';
        } else {
            $data['img'] = isset($data['img']) ? $data['img'] : geticonfromext($data['ext'], $data['type']);
        }
        $img = $data['img'];
        unset($data);
        return $img;
    }
    //文件名获取文件信息
    public function get_resources_by_pfid_name($pfid, $name) {
        return DB::fetch_first("select * from %t where pfid=%d and name = %s and `type` = 'folder' ", [$this->_table, $pfid, $name]);
    }
    //文件id获取文件信息
    public function get_resources_info_by_fid($fid) {
        return DB::fetch_first("select * from %t where oid = %d and `type` = 'folder' ", [$this->_table, $fid]);
    }
}