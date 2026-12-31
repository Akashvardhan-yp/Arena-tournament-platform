<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class Store extends ResourceController
{
    protected $format='json';
    private function playerId(int $uid): int
    {
        $r=db_connect()->table('player_profiles')->select('id')->where('user_id',$uid)->get()->getRowArray();
        return (int)($r['id']??0);
    }
    public function products()
    {
        $db=db_connect();
        $categories=$db->table('store_categories')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray();
        $products=$db->table('store_products')->where('is_active',1)->where('out_of_stock',0)->orderBy('sort_order')->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['categories'=>$categories,'products'=>$products]);
    }
    public function product($id)
    {
        $db = db_connect();
        $product = $db->table('store_products')->where('id',(int)$id)->where('is_active',1)->get()->getRowArray();
        if (!$product) return $this->failNotFound('Product not found.');
        $variants = $db->table('store_product_variants')->where('product_id',(int)$id)
            ->where('is_active',1)->orderBy('sort_order')->orderBy('id')->get()->getResultArray();
        return $this->respond(['product'=>$product,'variants'=>$variants]);
    }

    public function variants($productId)
    {
        $db = db_connect();
        if (!$db->table('store_products')->where('id',(int)$productId)->where('is_active',1)->countAllResults()) {
            return $this->failNotFound('Product not found.');
        }
        $variants = $db->table('store_product_variants')->where('product_id',(int)$productId)
            ->where('is_active',1)->orderBy('sort_order')->orderBy('id')->get()->getResultArray();
        return $this->respond(['variants'=>$variants]);
    }

    public function wishlist()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $rows=db_connect()->table('player_wishlists w')->select('w.id,w.product_id,p.name,p.image_url,p.price_paise,p.original_price_paise')->join('store_products p','p.id=w.product_id')->where('w.player_id',$pid)->orderBy('w.id','DESC')->get()->getResultArray();
        return $this->respond(['items'=>$rows]);
    }
    public function addWishlist($productId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid); $db=db_connect();
        if(!$db->table('store_products')->where('id',(int)$productId)->where('is_active',1)->countAllResults()) return $this->failNotFound('Product not found.');
        if(!$db->table('player_wishlists')->where('player_id',$pid)->where('product_id',(int)$productId)->countAllResults()) $db->table('player_wishlists')->insert(['player_id'=>$pid,'product_id'=>(int)$productId]);
        return $this->respond(['success'=>true]);
    }
    public function removeWishlist($productId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        db_connect()->table('player_wishlists')->where('player_id',$pid)->where('product_id',(int)$productId)->delete();
        return $this->respond(['success'=>true]);
    }
    public function addresses()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $rows=db_connect()->table('store_addresses')->where('player_id',$pid)->orderBy('is_default','DESC')->orderBy('id','DESC')->get()->getResultArray();
        return $this->respond(['addresses'=>$rows]);
    }
    public function deleteAddress($id)
    {
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $pid = $this->playerId($uid);
        $db = db_connect();
        $row = $db->table('store_addresses')->where('id',(int)$id)->where('player_id',$pid)->get()->getRowArray();
        if (!$row) return $this->failNotFound('Saved address not found.');
        if ($db->table('store_orders')->where('address_id',(int)$id)->countAllResults() > 0) {
            return $this->fail('This address is attached to an order and cannot be deleted.',409);
        }
        $db->table('store_addresses')->where('id',(int)$id)->where('player_id',$pid)->delete();
        return $this->respond(['success'=>true]);
    }

    public function saveAddress()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid); $d=$this->request->getJSON(true)??[];
        foreach(['full_name','phone','line1','city','state','pincode'] as $field) if(strlen(trim((string)($d[$field]??'')))<2) return $this->failValidationErrors('Complete all required shipping address fields.');
        $db=db_connect(); $row=['player_id'=>$pid,'full_name'=>substr(trim($d['full_name']),0,120),'phone'=>substr(trim($d['phone']),0,30),'line1'=>substr(trim($d['line1']),0,255),'line2'=>substr(trim((string)($d['line2']??'')),0,255),'city'=>substr(trim($d['city']),0,100),'state'=>substr(trim($d['state']),0,100),'pincode'=>substr(trim($d['pincode']),0,20),'is_default'=>!empty($d['is_default'])?1:0];
        if($row['is_default']) $db->table('store_addresses')->where('player_id',$pid)->update(['is_default'=>0]);
        if(!empty($d['id'])) $db->table('store_addresses')->where('id',(int)$d['id'])->where('player_id',$pid)->update($row);
        else $db->table('store_addresses')->insert($row);
        return $this->respond(['success'=>true,'id'=>(int)($d['id']??$db->insertID())]);
    }
    public function orders()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $orders=db_connect()->table('store_orders')->where('player_id',$pid)->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        foreach($orders as &$order) $order['items']=db_connect()->table('store_order_items')->where('order_id',$order['id'])->get()->getResultArray();
        return $this->respond(['orders'=>$orders]);
    }
    public function order($id)
    {
        $uid = (int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $pid = $this->playerId($uid);
        $db = db_connect();
        $order = $db->table('store_orders')->where('id',(int)$id)->where('player_id',$pid)->get()->getRowArray();
        if (!$order) return $this->failNotFound('Store order not found.');
        $order['items'] = $db->table('store_order_items')->where('order_id',(int)$id)->get()->getResultArray();
        return $this->respond(['order'=>$order]);
    }

    public function createOrder()
    {
        if($this->request->getHeaderLine('X-Arena-Email-Verified')!=='true') return $this->fail('Verify your email before using wallet purchases.',403);
        if(!\App\Libraries\MoneyFeaturePolicy::isEnabled()) return $this->fail('Wallet purchases are disabled until the live-money release gate is approved.',403);
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $pid=$this->playerId($uid);
        $d=$this->request->getJSON(true)??[]; $items=$d['items']??[]; $key=trim($this->request->getHeaderLine('Idempotency-Key'));
        if(!is_array($items) || !$items || count($items)>20 || strlen($key)<8 || strlen($key)>100) return $this->failValidationErrors('Provide 1-20 order items and an Idempotency-Key header.');
        $db=db_connect(); $old=$db->table('idempotency_keys')->where('user_id',$uid)->where('idempotency_key',$key)->get()->getRowArray();
        if($old && $old['operation']!=='store_order') return $this->fail('Idempotency key was already used for another operation.',409);
        if($old && $old['response_json']) return $this->respond(json_decode($old['response_json'],true));
        if($old) return $this->fail('This order request is already being processed. Retry with the same key.',409);
        $db->transBegin();
        try {
            $address=$db->query('SELECT * FROM store_addresses WHERE id=? AND player_id=? FOR UPDATE',[(int)($d['address_id']??0),$pid])->getRowArray();
            if(!$address) { $db->transRollback(); return $this->failValidationErrors('Select a saved shipping address.'); }
            $lineItems=[]; $subtotal=0;
            foreach($items as $item) {
                $productId=(int)($item['product_id']??0); $qty=(int)($item['quantity']??0); $variantId=(int)($item['variant_id']??0);
                if($productId<1 || $qty<1 || $qty>10) throw new \InvalidArgumentException('Invalid product or quantity.');
                $product=$db->query('SELECT * FROM store_products WHERE id=? AND is_active=1 FOR UPDATE',[$productId])->getRowArray();
                if(!$product) throw new \RuntimeException('A selected product is unavailable.');
                $variant=null;
                if($variantId>0) {
                    $variant=$db->query('SELECT * FROM store_product_variants WHERE id=? AND product_id=? AND is_active=1 FOR UPDATE',[$variantId,$productId])->getRowArray();
                    if(!$variant || (int)$variant['stock_quantity']<$qty) throw new \RuntimeException('A selected product variant is unavailable or out of stock.');
                    $unitPrice=(int)$variant['price_paise'];
                } else {
                    if((int)$product['stock_quantity']<$qty || (int)$product['out_of_stock']) throw new \RuntimeException('A selected product is unavailable or out of stock.');
                    $unitPrice=(int)$product['price_paise'];
                }
                if($unitPrice<1) throw new \RuntimeException('A selected product has an invalid price.');
                $line=$unitPrice*$qty; $subtotal+=$line;
                $lineItems[]=['product'=>$product,'variant'=>$variant,'quantity'=>$qty,'unit_price'=>$unitPrice,'line_total'=>$line];
            }
            if($subtotal<1) throw new \InvalidArgumentException('Order total is invalid.');
            $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[$uid])->getRowArray();
            if(!$wallet || $wallet['status']!=='active') { $db->transRollback(); return $this->fail('Wallet is unavailable.',409); }
            // Wallet row lock serializes this player's concurrent store requests.
            $replayed=$db->query('SELECT operation,response_json FROM idempotency_keys WHERE user_id=? AND idempotency_key=? FOR UPDATE',[$uid,$key])->getRowArray();
            if($replayed) {
                $db->transRollback();
                if($replayed['operation']!=='store_order') return $this->fail('Idempotency key was already used for another operation.',409);
                if($replayed['response_json']) return $this->respond(json_decode($replayed['response_json'],true));
                return $this->fail('This order request is already being processed. Retry with the same key.',409);
            }
            $spendable=(int)$wallet['deposit_paise']+(int)$wallet['winnings_paise'];
            if($spendable<$subtotal) { $db->transRollback(); return $this->fail('Insufficient spendable wallet balance. Bonus balance cannot be used for shop orders.',409); }
            $fromDeposit=min((int)$wallet['deposit_paise'],$subtotal); $fromWinnings=$subtotal-$fromDeposit;
            $newDeposit=(int)$wallet['deposit_paise']-$fromDeposit; $newWinnings=(int)$wallet['winnings_paise']-$fromWinnings;
            $totalBalance=$newDeposit+$newWinnings+(int)$wallet['bonus_paise'];
            $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit,'winnings_paise'=>$newWinnings]);
            $db->table('store_orders')->insert([
                'player_id'=>$pid,'address_id'=>$address['id'],'status'=>'processing','payment_method'=>'wallet','subtotal_paise'=>$subtotal,'total_amount_paise'=>$subtotal,'wallet_deposit_paise'=>$fromDeposit,'wallet_winnings_paise'=>$fromWinnings,
                'shipping_full_name'=>$address['full_name'],'shipping_phone'=>$address['phone'],'shipping_line1'=>$address['line1'],'shipping_line2'=>$address['line2'],
                'shipping_city'=>$address['city'],'shipping_state'=>$address['state'],'shipping_pincode'=>$address['pincode'],
            ]);
            $orderId=(int)$db->insertID();
            foreach($lineItems as $line) {
                $product=$line['product']; $variant=$line['variant'];
                $db->table('store_order_items')->insert([
                    'order_id'=>$orderId,'product_id'=>$product['id'],'product_name'=>$product['name'],
                    'product_image_url'=>$product['image_url'],'unit_price_paise'=>$line['unit_price'],
                    'quantity'=>$line['quantity'],'line_total_paise'=>$line['line_total'],
                    'variant_id'=>$variant['id']??null,'variant_name'=>$variant['name']??null,
                    'variant_options'=>$variant['options']??null,
                ]);
                if($variant) {
                    $db->table('store_product_variants')->where('id',$variant['id'])
                        ->set('stock_quantity','stock_quantity-'.$line['quantity'],false)->update();
                    $db->query(
                        'UPDATE store_products SET out_of_stock = NOT EXISTS (
                           SELECT 1 FROM store_product_variants WHERE product_id=? AND is_active=1 AND stock_quantity>0
                         ) WHERE id=?',
                        [(int)$product['id'],(int)$product['id']]
                    );
                } else {
                    $db->table('store_products')->where('id',$product['id'])
                        ->set('stock_quantity','stock_quantity-'.$line['quantity'],false)
                        ->set('out_of_stock','(stock_quantity-'.$line['quantity'].' <= 0)',false)->update();
                }
            }
            $db->table('wallet_ledger')->insert(['wallet_account_id'=>$wallet['id'],'user_id'=>$uid,'entry_type'=>'shop_purchase','amount_paise'=>-$subtotal,'balance_after_paise'=>$totalBalance,'deposit_delta_paise'=>-$fromDeposit,'winnings_delta_paise'=>-$fromWinnings,'bonus_delta_paise'=>0,'reference_type'=>'store_order','reference_id'=>$orderId,'idempotency_key'=>'so:'.hash('sha256',$key),'description'=>'Shop order payment']);
            $payload=['success'=>true,'order_id'=>$orderId,'total_amount_paise'=>$subtotal,'status'=>'processing'];
            $db->table('idempotency_keys')->insert(['user_id'=>$uid,'idempotency_key'=>$key,'operation'=>'store_order','response_json'=>json_encode($payload)]);
            if($db->transStatus()===false) throw new \RuntimeException('Store order transaction failed');
            $db->transCommit();
            return $this->respondCreated($payload);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Store order failed: '.$e->getMessage());
            return $this->failServerError('Could not complete store order.');
        }
    }
}
