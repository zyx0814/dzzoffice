<?php
if (!defined('IN_DZZ')) {
    exit('Access Denied');
}

class table_resources_meta extends dzz_table {
    public function __construct() {

        $this->_table = 'resources_meta';
        $this->_pk = 'id';
        $this->_pre_cache_key = 'resources_meta_';
        $this->_cache_ttl = 60 * 60;
        parent::__construct();
    }

    public function delete_by_id($id) {
        if (!$data = parent::fetch($id)) return false;
        if ($ret = parent::delete($id)) {
            if ($data['key'] == 'icon' && $data['value'] > 0) {
                C::t('attachment')->delete_by_aid($data['value']);
                C::t('resources')->clear_cache('resourcesdata_' . $data['rid']);
            }
            $this->clear_cache($this->_pre_cache_key.'data_'.$data['rid']);
            $this->clear_cache($this->_pre_cache_key.'data_'.$data['rid'].'_'.$data['key']);
        }
        return $ret;
    }

    public function update($id, $setarr, $unbuffered = false, $low_priority = false) {
        if (!$data = parent::fetch($id)) return false;
        $setarr['editdateline'] = TIMESTAMP;
        $ret = parent::update($id, $setarr);
        if ($ret) {
            if ($setarr['key'] == 'icon') {
                if ($data['value'] && $data['value'] != $setarr['value']) C::t('attachment')->delete_by_aid($data['value']);
                C::t('attachment')->addcopy_by_aid($setarr['value']);
                C::t('resources')->clear_cache('resourcesdata_' . $data['rid']);
            }
            $this->clear_cache($this->_pre_cache_key.'data_'.$data['rid']);
            $this->clear_cache($this->_pre_cache_key.'data_'.$data['rid'].'_'.$data['key']);
        }
        return $ret;
    }

    public function insert($setarr, $return_insert_id = false, $replace = false, $silent = false) {
        if ($id = DB::result_first("select id from %t where rid=%s and `key`=%s", [$this->_table, $setarr['rid'], $setarr['key']])) {
            $ret = self::update($id, $setarr);
        } else {
            $setarr['dateline'] = TIMESTAMP;
            if ($id = parent::insert($setarr, 1)) {
                if ($setarr['key'] == 'icon') {
                    C::t('attachment')->addcopy_by_aid($setarr['value']);
                    C::t('resources')->clear_cache('resourcesdata_' . $setarr['rid']);
                }
                $this->clear_cache($this->_pre_cache_key.'data_'.$setarr['rid']);
                $this->clear_cache($this->_pre_cache_key.'data_'.$setarr['rid'].'_'.$setarr['key']);
            }
        }
        return $id;
    }

    public function fetch_by_rid($rid, $isval = false) {
        $cachekey = $this->_pre_cache_key.'data_'.$rid;
        if ($returndata = $this->fetch_cache($cachekey)) {
            return $isval ? $this->extract_values($returndata) : $returndata;
        }
        $returndata = [];
        foreach (DB::fetch_all("select * from %t where rid = %s", [$this->_table, $rid]) as $val) {
            if ($val['key'] == 'icon') {
                $val['value'] = C::t('attachment')->getThumbByAid($val['value'], 0, 0, 1);
            }
            $returndata[$val['key']] = [
                'value' => $val['value'],
                'dateline' => $val['dateline'],
                'editdateline' => $val['editdateline']
            ];
        }
        $this->store_cache($cachekey, $returndata);
        return $isval ? $this->extract_values($returndata) : $returndata;
    }

    private function extract_values($data) {
        return array_map(function($item) {
            return is_array($item) ? $item['value'] : $item;
        }, $data);
    }

    public function fetch_by_key($rid, $key,$isval = false) {
        $cachekey = $this->_pre_cache_key.'data_'.$rid.'_'.$key;
        if ($returndata = $this->fetch_cache($cachekey)) {
            if ($isval) {
                return $returndata['value'];
            }
            return $returndata;
        }
        $returndata = DB::fetch_first("SELECT * FROM %t WHERE rid = %s AND `key` = %s", [$this->_table, $rid, $key]);
        if ($returndata) {
            if ($returndata['key'] == 'icon') {
                $returndata['value'] = C::t('attachment')->getThumbByAid($returndata['value'], 0, 0, 1);
            }
            $this->store_cache($cachekey, $returndata);
            if ($isval) {
                return $returndata['value'];
            }
        }
        return $returndata;
    }

    public function delete_by_rid($rid) {
        $i = 0;
        foreach (DB::fetch_all("select id from %t where rid=%s", [$this->_table, $rid]) as $value) {
            if (self::delete_by_id($value['id'])) {
                $i++;
            }
        }
        return $i;
    }

    public function delete_by_key($rid, $key) {
        $i = 0;
        foreach (DB::fetch_all("select id from %t where rid=%s and `key`=%d", [$this->_table, $rid, $key]) as $value) {
            if (self::delete_by_id($value['id'])) {
                $i++;
            }
        }
        return $i;
    }

    public function update_by_key($rid, $keyarr) {
        $i = 0;
        foreach ($keyarr as $k => $v) {
             $setarr = [
                'rid' => $rid,
                'key' => $k,
                'value' => $v
             ];
            if (self::insert($setarr)) {
                $i++;
            }
        }
        return $i;
    }
}